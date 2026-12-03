// Popup : mode liste (docs/specs/001-version-0-1.md). Aucun appel réseau ici : tout passe par le service worker.
import { t, traduirePage } from '../shared/i18n.js';
import { couleurNote, formaterNote } from '../shared/notes.js';
import { detecterFilms } from '../content/detection.js';

/** Sélection envoyée par le menu contextuel, valable une minute. */
const DUREE_SELECTION = 60 * 1000;
/** Espace fine insécable avant « % ». */
const ESPACE_FINE = String.fromCharCode(0x202f);

/**
 * @typedef {{ id: number, demande: any, resultat: any | null }} Ligne
 */
const etat = {
  /** @type {Ligne[]} */ lignes: [],
  filtre: 0,
  /** @type {string | null} */ mode: null,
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

/** @param {string | null} motif */
function afficherAlerte(motif) {
  $('alerte').hidden = !motif;
  if (motif) $('alerte-texte').textContent = t(`erreur_${motif.replace(/-/g, "_")}`);
}

/** @param {string | undefined} url */
const urlSure = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);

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
  const couleur = couleurNote(note);
  const libelle = note === null ? t('sansNote') : t(r.film.source === 'tmdb' ? 'noteTmdb' : 'noteImdb', formaterNote(note));
  return creer('span', { class: `note note--${couleur}`, 'aria-label': libelle, title: libelle, texte: formaterNote(note) });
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

  const enfants = [
    affiche,
    creer('div', { class: 'film__texte' }, [creer('p', { class: 'film__titre' }, [titre]), creer('p', { class: 'film__meta', texte: meta(ligne) })]),
    pastille(ligne),
  ];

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
  const visibles = etat.lignes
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
  $('aucun-au-dessus').hidden = Boolean(visibles.length) || enAttente;
  $('aucun-au-dessus').textContent = t('aucunAuDessus', String(etat.filtre));

  const erreur = etat.lignes.find((l) => l.resultat?.etat === 'erreur');
  afficherAlerte(erreur ? erreur.resultat.motif : null);
}

/**
 * @param {Ligne} ligne
 * @param {any} candidat
 */
async function retenir(ligne, candidat) {
  ligne.resultat = null;
  rendre();
  ligne.resultat = await envoyer({ type: 'retenir', demande: ligne.demande, candidat });
  rendre();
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

/** @returns {Promise<{ demandes: any[], site: string } | null>} null : page fermée aux extensions */
async function lirePage() {
  const [onglet] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!onglet?.id || (onglet.url && !/^https?:/.test(onglet.url))) return null;
  try {
    const [retour] = await chrome.scripting.executeScript({ target: { tabId: onglet.id }, func: detecterFilms });
    const site = onglet.url ? new URL(onglet.url).hostname.replace(/^www\./, '') : '';
    return { demandes: Array.isArray(retour?.result) ? retour.result : [], site };
  } catch {
    return null;
  }
}

async function demarrer() {
  traduirePage();
  const ouvrirOptions = () => chrome.runtime.openOptionsPage();
  $('bouton-options').addEventListener('click', ouvrirOptions);
  $('lien-options').addEventListener('click', ouvrirOptions);
  $('vide-action').addEventListener('click', ouvrirOptions);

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
  let compte;
  if (selection) {
    demandes = [selection];
    compte = t('selectionCherchee');
  } else {
    const page = await lirePage();
    if (!page) return afficherVide('pageInterdite');
    demandes = page.demandes;
    compte = demandes.length === 1 ? t('unFilmSur', page.site) : t('filmsSur', String(demandes.length), page.site);
  }
  if (!demandes.length) return afficherVide('aucunFilm');

  $('compte').textContent = compte;
  $('outils').hidden = false;
  etat.lignes = demandes.map((demande, id) => ({ id, demande, resultat: null }));
  rendre();

  await Promise.all(
    etat.lignes.map(async (ligne) => {
      ligne.resultat = await envoyer({ type: 'chercher', demande: ligne.demande });
      rendre();
    }),
  );
  afficherPied();
}

demarrer();
