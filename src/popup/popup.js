// Popup : mode liste et choix du mode par site (specs 001 à 004). Aucun appel réseau ici : tout passe par le service worker.
import '../content/detection.js'; // fonctions pures de __verdict (cleSite)
import { t, traduirePage } from '../shared/i18n.js';
import { couleurNote, formaterNote } from '../shared/notes.js';
import { lireReglages } from '../shared/reglages.js';
import { FICHIERS_PASTILLES, TOUS_LES_SITES, autresDomaines, motifOrigine } from '../shared/pastilles.js';

/** Sélection envoyée par le menu contextuel, valable une minute. */
const DUREE_SELECTION = 60 * 1000;
/** Espace fine insécable avant « % ». */
const ESPACE_FINE = String.fromCharCode(0x202f);
/** Sources de la détection générique : leurs titres introuvables sont résumés, pas listés. */
const GENERIQUES = new Set(['titre', 'affiche']);

/** @typedef {{ id: number, demande: any, resultat: any | null }} Ligne */
const etat = {
  /** @type {Ligne[]} */ lignes: [],
  filtre: 0,
  /** @type {string | null} */ mode: null,
  seuils: { orange: 5, jaune: 7, vert: 8 },
  /** @type {{ id: number, origine: string, hote: string } | null} */ onglet: null,
};

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {any} message */
const envoyer = (message) => chrome.runtime.sendMessage(message);

/**
 * @param {string} balise
 * @param {Record<string, any>} [attributs]
 * @param {(Node | string | null | undefined)[]} [enfants]
 */
function creer(balise, attributs = {}, enfants = []) {
  const el = document.createElement(balise);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'texte') el.textContent = String(v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const e of enfants) if (e != null) el.append(e);
  return el;
}

/** @param {string} id */
function icone(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', id);
  svg.append(use);
  return svg;
}

/** @param {'sansCle' | 'aucunFilm' | 'pageInterdite'} cas */
function afficherVide(cas) {
  const icones = { sansCle: '#i-cle', aucunFilm: '#i-film', pageInterdite: '#i-interdit' };
  $('vide-icone').setAttribute('href', icones[cas]);
  $('vide-titre').textContent = t(`${cas}Titre`);
  $('vide-texte').textContent = t(`${cas}Texte`);
  $('vide-action').hidden = cas !== 'sansCle';
  $('vide').hidden = false;
  $('liste').hidden = true;
  $('outils').hidden = true;
}

/** @param {string | null} texte */
function afficherAlerte(texte) {
  $('alerte').hidden = !texte;
  if (texte) $('alerte-texte').textContent = texte;
}

/** @param {string} motif */
const messageErreur = (motif) => t(`erreur_${motif.replace(/-/g, '_')}`);

/** @param {string | undefined} url */
const urlSure = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);

/** @param {Ligne} ligne */
const nonReconnue = (ligne) => GENERIQUES.has(ligne.demande.source) && ligne.resultat?.etat === 'introuvable';

/** @param {Ligne} ligne */
function rang(ligne) {
  const r = ligne.resultat;
  if (r?.etat === 'trouve' && r.film.note !== null) return [0, -r.film.note];
  if (!r) return [1, 0];
  if (r.etat === 'trouve') return [2, 0];
  if (r.etat === 'incertain') return [3, 0];
  return [4, 0];
}

/** @param {Ligne} ligne */
function meta(ligne) {
  const r = ligne.resultat;
  const annee = (r?.etat === 'trouve' && r.film.annee) || ligne.demande.annee;
  const morceaux = [annee ? String(annee) : null];
  if (!r) morceaux.push(t('recherche'));
  else if (r.etat === 'trouve') {
    const f = r.film;
    if (f.source === 'tmdb') morceaux.push(t('etiquetteTmdb'));
    if (f.rottenTomatoes !== null) morceaux.push(`RT ${f.rottenTomatoes}${ESPACE_FINE}%`);
    if (f.metacritic !== null) morceaux.push(`Metacritic ${f.metacritic}`);
    if (f.note === null) morceaux.push(t('sansNote'));
  } else if (r.etat === 'incertain') morceaux.push(t('aConfirmer'));
  else if (r.etat === 'introuvable') morceaux.push(t('introuvable', etat.mode === 'tmdb' ? 'TMDB' : etat.mode === 'omdb' ? 'OMDb' : 'TMDB, OMDb'));
  return morceaux.filter(Boolean).join(' · ');
}

/** @param {Ligne} ligne */
function pastille(ligne) {
  const r = ligne.resultat;
  if (!r) return creer('span', { class: 'note note--attente', 'aria-label': t('noteEnAttente'), texte: '0,0' });
  const note = r.etat === 'trouve' ? r.film.note : null;
  const couleur = couleurNote(note, etat.seuils);
  const libelle = note === null ? t('sansNote') : t(r.film.source === 'tmdb' ? 'noteTmdb' : 'noteImdb', formaterNote(note));
  return creer('span', { class: `note note--${couleur}`, 'aria-label': libelle, title: libelle, texte: formaterNote(note) });
}

/** @param {number} index */
async function reperer(index) {
  if (!etat.onglet) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: etat.onglet.id }, func: (i) => globalThis.__verdict?.reperer(i), args: [index] });
    window.close();
  } catch {
    // Page rechargée entre-temps : rien à repérer.
  }
}

/** @param {Ligne} ligne */
function ligneFilm(ligne) {
  const r = ligne.resultat;
  const film = r?.etat === 'trouve' ? r.film : null;
  const source = urlSure(ligne.demande.affiche) ?? urlSure(film?.affiche);
  const affiche = source
    ? creer('img', { class: 'affiche', src: source, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
    : creer('span', { class: 'affiche', 'aria-hidden': 'true' });
  if (affiche instanceof HTMLImageElement) affiche.addEventListener('error', () => affiche.replaceWith(creer('span', { class: 'affiche', 'aria-hidden': 'true' })), { once: true });

  const titre = film
    ? creer('a', { href: film.lien, target: '_blank', rel: 'noopener noreferrer', texte: ligne.demande.titre })
    : document.createTextNode(ligne.demande.titre);

  const actions = creer('div', { class: 'film__actions' }, [
    ligne.demande.reperable && etat.onglet
      ? creer('button', { class: 'ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm film__reperer', type: 'button', 'aria-label': t('reperer', ligne.demande.titre), title: t('reperer', ligne.demande.titre), onclick: () => reperer(ligne.demande.index) }, [icone('#i-viser')])
      : null,
    pastille(ligne),
  ]);

  const enfants = [affiche, creer('div', { class: 'film__texte' }, [creer('p', { class: 'film__titre' }, [titre]), creer('p', { class: 'film__meta', texte: meta(ligne) })]), actions];

  if (r?.etat === 'incertain') {
    const choix = r.candidats.map((/** @type {any} */ c) => {
      const nom = c.annee ? `${c.titre} (${c.annee})` : c.titre;
      return creer('li', {}, [
        creer('button', { class: 'ui-btn ui-btn--outline ui-btn--sm', type: 'button', 'aria-label': t('choisirCandidat', nom), onclick: () => retenir(ligne, c) }, [creer('span', { texte: nom })]),
      ]);
    });
    enfants.push(creer('ul', { class: 'candidats' }, choix));
  }
  return creer('li', { class: `film${r?.etat === 'incertain' ? ' film--incertain' : ''}` }, enfants);
}

function rendre() {
  const affichables = etat.lignes.filter((l) => !nonReconnue(l));
  const visibles = affichables
    .filter((l) => {
      if (!etat.filtre) return true;
      const r = l.resultat;
      return r?.etat === 'trouve' && r.film.note !== null && Math.round(r.film.note * 10) / 10 >= etat.filtre;
    })
    .sort((a, b) => {
      const [ga, va] = rang(a);
      const [gb, vb] = rang(b);
      return ga - gb || va - vb || a.id - b.id;
    });
  $('liste').replaceChildren(...visibles.map(ligneFilm));
  $('liste').hidden = !visibles.length;
  const enAttente = etat.lignes.some((l) => !l.resultat);
  $('aucun-au-dessus').hidden = Boolean(visibles.length) || enAttente || !etat.filtre;
  $('aucun-au-dessus').textContent = t('aucunAuDessus', String(etat.filtre));

  const nonReconnus = etat.lignes.length - affichables.length;
  $('non-reconnus').hidden = !nonReconnus;
  $('non-reconnus').textContent = nonReconnus === 1 ? t('unNonReconnu') : t('nonReconnus', String(nonReconnus));
  if (!enAttente && !affichables.length) afficherVide('aucunFilm');

  const erreur = etat.lignes.find((l) => l.resultat?.etat === 'erreur');
  afficherAlerte(erreur ? messageErreur(erreur.resultat.motif) : null);
}

/**
 * @param {Ligne} ligne
 * @param {any} candidat
 */
async function retenir(ligne, candidat) {
  ligne.resultat = null;
  rendre();
  ligne.resultat = await envoyer({ type: 'retenir', demande: demandePure(ligne.demande), candidat });
  rendre();
}

/** La demande sans les champs propres à la page. @param {any} d */
function demandePure(d) {
  const { index: _i, reperable: _r, source: _s, affiche: _a, ...demande } = d;
  return demande;
}

async function afficherPied() {
  const info = await envoyer({ type: 'etat' });
  etat.mode = info.mode;
  $('pied').textContent = info.mode === 'tmdb' ? t('sourcesPied') : info.mode ? t('quotaPied', info.quota.toLocaleString('fr-FR'), info.limite.toLocaleString('fr-FR')) : '';
  return info;
}

/** Titre choisi par le menu contextuel, s'il est récent. */
async function lireSelectionEnAttente() {
  const { selection } = await chrome.storage.session.get('selection');
  if (!selection) return null;
  await chrome.storage.session.remove('selection');
  if (Date.now() - selection.temps > DUREE_SELECTION) return null;
  return { titre: selection.titre, annee: selection.annee };
}

/** @returns {Promise<{ demandes: any[] } | null>} null : page fermée aux extensions */
async function lirePage() {
  const [onglet] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!onglet?.id || !onglet.url || !/^https?:/.test(onglet.url)) return null;
  const url = new URL(onglet.url);
  etat.onglet = { id: onglet.id, origine: url.origin, hote: url.hostname.replace(/^www\./, '') };
  try {
    await chrome.scripting.executeScript({ target: { tabId: onglet.id }, files: ['src/content/detection.js'] });
    const [retour] = await chrome.scripting.executeScript({ target: { tabId: onglet.id }, func: () => globalThis.__verdict?.detecterPourPopup() ?? [] });
    return { demandes: Array.isArray(retour?.result) ? retour.result : [] };
  } catch {
    etat.onglet = null;
    return null;
  }
}

/* ---------- Mode du site : liste ou pastilles (specs 003 et 004) ---------- */

async function lireSites() {
  const { sites = {} } = await chrome.storage.local.get('sites');
  return /** @type {Record<string, 'pastilles' | 'liste'>} */ (sites);
}

/** @param {string} origine */
const hoteDe = (origine) => new URL(origine).hostname.replace(/^www\./, '');

/** @param {'liste' | 'pastilles'} mode */
function cocherMode(mode) {
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-checked', String(/** @type {HTMLElement} */ (b).dataset.mode === mode));
}

async function activerPastilles() {
  const o = etat.onglet;
  if (!o) return;
  // La demande d'autorisation suit le clic sans rien attendre d'autre.
  const accorde = await chrome.permissions.request({ origins: [motifOrigine(o.origine)] });
  if (!accorde) {
    cocherMode('liste');
    afficherAlerte(t('autorisationRefusee'));
    return;
  }
  const sites = await lireSites();
  const anciens = autresDomaines(sites, o.origine, globalThis.__verdict.cleSite);
  for (const a of anciens) delete sites[a];
  sites[o.origine] = 'pastilles';
  await chrome.storage.local.set({ sites });
  if (anciens.length) await chrome.permissions.remove({ origins: anciens.map(motifOrigine) }).catch(() => {});
  await envoyer({ type: 'synchroniser' });
  await chrome.scripting.executeScript({ target: { tabId: o.id }, files: [...FICHIERS_PASTILLES] }).catch(() => {});
  cocherMode('pastilles');
  $('proposition').hidden = true;
}

async function activerListe() {
  const o = etat.onglet;
  if (!o) return;
  await chrome.scripting.executeScript({ target: { tabId: o.id }, func: () => globalThis.__verdictPastilles?.arreter() }).catch(() => {});
  const sites = await lireSites();
  const { tousLesSites } = await lireReglages(chrome.storage.local);
  if (tousLesSites) sites[o.origine] = 'liste';
  else delete sites[o.origine];
  await chrome.storage.local.set({ sites });
  if (!tousLesSites) await chrome.permissions.remove({ origins: [motifOrigine(o.origine)] }).catch(() => {});
  await envoyer({ type: 'synchroniser' });
  cocherMode('liste');
}

/** @param {{ modeDefaut: string, tousLesSites: boolean }} reglages */
async function preparerModes(reglages) {
  const o = etat.onglet;
  if (!o) return;
  const sites = await lireSites();
  const large = reglages.tousLesSites && (await chrome.permissions.contains({ origins: [...TOUS_LES_SITES] }));
  const pastilles = sites[o.origine] === 'pastilles' || (large && sites[o.origine] !== 'liste');
  cocherMode(pastilles ? 'pastilles' : 'liste');
  $('modes').hidden = false;
  for (const b of document.querySelectorAll('[data-mode]')) {
    b.addEventListener('click', () => {
      const voulu = /** @type {HTMLElement} */ (b).dataset.mode;
      if (b.getAttribute('aria-checked') === 'true') return;
      if (voulu === 'pastilles') activerPastilles();
      else activerListe();
    });
  }
  if (pastilles) return;
  const anciens = autresDomaines(sites, o.origine, globalThis.__verdict.cleSite);
  if (anciens.length) {
    $('proposition-texte').textContent = t('nouveauDomaine', hoteDe(anciens[0]));
    $('proposition-action').textContent = t('activerIci');
  } else if (reglages.modeDefaut === 'pastilles' && !(o.origine in sites)) {
    $('proposition-texte').textContent = t('proposerPastilles');
    $('proposition-action').textContent = t('activerPastilles');
  } else return;
  $('proposition').hidden = false;
  $('proposition-action').addEventListener('click', activerPastilles);
}

/* ---------- Démarrage ---------- */

async function demarrer() {
  traduirePage();
  const ouvrirOptions = () => chrome.runtime.openOptionsPage();
  $('bouton-options').addEventListener('click', ouvrirOptions);
  $('lien-options').addEventListener('click', ouvrirOptions);
  $('vide-action').addEventListener('click', ouvrirOptions);

  const reglages = await lireReglages(chrome.storage.local);
  etat.seuils = reglages.seuils;
  const { filtre = 0 } = await chrome.storage.local.get('filtre');
  etat.filtre = Number(filtre) || 0;
  const select = /** @type {HTMLSelectElement} */ ($('filtre'));
  select.value = String(etat.filtre);
  select.addEventListener('change', () => {
    etat.filtre = Number(select.value);
    chrome.storage.local.set({ filtre: etat.filtre });
    rendre();
  });

  const info = await afficherPied();
  if (!info.mode) return afficherVide('sansCle');

  const selection = await lireSelectionEnAttente();
  let demandes;
  if (selection) {
    demandes = [selection];
    $('compte').textContent = t('selectionCherchee');
  } else {
    const page = await lirePage();
    if (!page || !etat.onglet) return afficherVide('pageInterdite');
    await preparerModes(reglages);
    demandes = page.demandes;
  }
  if (!demandes.length) return afficherVide('aucunFilm');

  const compter = () => {
    if (selection || !etat.onglet) return;
    const n = etat.lignes.filter((l) => !nonReconnue(l)).length;
    $('compte').textContent = n === 1 ? t('unFilmSur', etat.onglet.hote) : t('filmsSur', String(n), etat.onglet.hote);
  };
  $('outils').hidden = false;
  etat.lignes = demandes.map((demande, id) => ({ id, demande, resultat: null }));
  compter();
  rendre();

  await Promise.all(
    etat.lignes.map(async (ligne) => {
      ligne.resultat = await envoyer({ type: 'chercher', demande: demandePure(ligne.demande) });
      compter();
      rendre();
    }),
  );
  afficherPied();
}

demarrer();
