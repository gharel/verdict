// Popup : mode liste et choix du mode par site (specs 001 à 004). Aucun appel réseau ici : tout passe par le service worker.
import '../content/detection.js'; // fonctions pures de __verdict (cleSite)
import { chargerTextes, t, traduirePage, ecrireEntier, langue } from '../shared/i18n.js';

const LANGUE = langue();
import { couleurNote, formaterNote } from '../shared/notes.js';
import { lireReglages } from '../shared/reglages.js';
import { versionPerimee } from '../shared/version.js';
import { TOUS_LES_SITES, autresDomaines, motifOrigine } from '../shared/pastilles.js';

/** Sélection envoyée par le menu contextuel, valable une minute. */
const DUREE_SELECTION = 60 * 1000;
/** Espace fine insécable avant « % ». */
const ESPACE_FINE = String.fromCharCode(0x202f);
/** Sources de la détection générique : leurs titres introuvables sont résumés, pas listés. */
const GENERIQUES = new Set(['titre', 'affiche']);

/** @typedef {{ id: number, demande: any, resultat: any | null, saisonsOuvertes?: boolean, saisons?: any[] | 'chargement', erreurSaisons?: string | null }} Ligne */
const etat = {
  /** @type {Ligne[]} */ lignes: [],
  filtre: 0,
  /** @type {'tout' | 'film' | 'serie'} */ type: 'tout',
  series: true,
  anilist: true,
  /** @type {string | null} */ mode: null,
  seuils: { orange: 5, jaune: 7, vert: 8 },
  /** @type {{ id: number, origine: string, hote: string } | null} */ onglet: null,
  /** @type {string[]} */ anciens: [],
  pastillesPosees: false,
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
  $('types').hidden = true;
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

/**
 * Période d'une série : « 2005–2013 », « depuis 2022 » ou « 2021 ».
 * @param {any} f
 */
function periode(f) {
  if (!f.annee) return null;
  if (f.anneeFin && f.anneeFin !== f.annee) return `${f.annee}–${f.anneeFin}`;
  if (f.enCours) return t('depuisAnnee', String(f.annee));
  return String(f.annee);
}

/** @param {number | null | undefined} n */
const nombreSaisons = (n) => (!n ? null : n === 1 ? t('uneSaison') : t('nSaisons', String(n)));

/** @param {Ligne} ligne */
function meta(ligne) {
  const r = ligne.resultat;
  const film = r?.etat === 'trouve' ? r.film : null;
  const serie = film ? film.type === 'serie' : ligne.demande.type === 'serie';
  const annee = (film && film.annee) || ligne.demande.annee;
  const morceaux = serie
    ? [t('serie'), film ? periode(film) : annee ? String(annee) : null, film ? nombreSaisons(film.saisons) : null]
    : [annee ? String(annee) : null];
  if (!r) morceaux.push(t('recherche'));
  else if (r.etat === 'trouve') {
    const f = r.film;
    if (f.source === 'tmdb') morceaux.push(t('etiquetteTmdb'));
    if (f.source === 'anilist') {
      morceaux.push(f.saisonAnime ? t('anilistSaison', String(f.saisonAnime)) : 'AniList');
      if (f.votes) morceaux.push(t('votants', ecrireEntier(f.votes)));
    }
    if (f.rottenTomatoes !== null) morceaux.push(`RT ${f.rottenTomatoes}${ESPACE_FINE}%`);
    if (f.metacritic !== null) morceaux.push(`Metacritic ${f.metacritic}`);
    if (f.note === null) morceaux.push(t('sansNote'));
  } else if (r.etat === 'incertain') morceaux.push(t('aConfirmer'));
  else if (r.etat === 'introuvable') {
    // Seuls les services réellement consultés : avec une clé TMDB, la recherche par titre ne passe pas par OMDb.
    const cles = !etat.mode ? '' : etat.mode === 'omdb' ? 'OMDb' : etat.mode === 'les-deux' && ligne.demande.imdbId ? 'OMDb, TMDB' : 'TMDB';
    const sources = ligne.demande.type === 'anime' && etat.anilist ? ['AniList', cles] : [cles || 'TMDB, OMDb'];
    morceaux.push(t('introuvable', sources.filter(Boolean).join(', ')));
  }
  return morceaux.filter(Boolean).join(' · ');
}

/** Libellé de la note selon sa source. @type {Record<string, string>} */
const NOTE_PAR_SOURCE = { imdb: 'noteImdb', tmdb: 'noteTmdb', anilist: 'noteAnilist' };

/** @param {Ligne} ligne */
function pastille(ligne) {
  const r = ligne.resultat;
  if (!r) return creer('span', { class: 'note note--attente', 'aria-label': t('noteEnAttente'), texte: '0,0' });
  const note = r.etat === 'trouve' ? r.film.note : null;
  const couleur = couleurNote(note, etat.seuils);
  const libelle = note === null ? t('sansNote') : t(NOTE_PAR_SOURCE[r.film.source] ?? 'noteImdb', formaterNote(note, LANGUE));
  return creer('span', { class: `note note--${couleur}`, 'aria-label': libelle, title: libelle, texte: formaterNote(note, LANGUE) });
}

/**
 * Petite pastille de note (saisons).
 * @param {number | null} note
 * @param {string} libelle
 */
function pastilleSaison(note, libelle) {
  return creer('span', { class: `note note--petite note--${couleurNote(note, etat.seuils)}`, 'aria-label': libelle, title: libelle, texte: formaterNote(note, LANGUE) });
}

/** @param {any} s Note de saison */
function ligneSaison(s) {
  const nom = t('saisonN', String(s.saison));
  const libelle = t(s.source === 'tmdb' ? 'noteSaisonTmdb' : 'noteSaisonImdb', String(s.saison), formaterNote(s.note, LANGUE));
  const detail = [(s.episodes === 1 ? t('unEpisodeNote') : t('episodesNotes', String(s.episodes))), s.enCours ? t('saisonEnCours') : null].filter(Boolean).join(' · ');
  return creer('li', {}, [creer('span', { class: 'saisons__nom', texte: nom }), creer('span', { class: 'saisons__detail', texte: detail }), pastilleSaison(s.note, libelle)]);
}

/** Déplie ou replie les notes de toutes les saisons ; chargées au premier dépliage. @param {Ligne} ligne */
async function basculerSaisons(ligne) {
  ligne.saisonsOuvertes = !ligne.saisonsOuvertes;
  rendre();
  if (!ligne.saisonsOuvertes || ligne.saisons) return;
  const r = /** @type {any} */ (ligne.resultat);
  ligne.saisons = 'chargement';
  rendre();
  const reponse = await envoyer({ type: 'saisons', serie: { imdbId: r.film.imdbId, tmdbId: r.film.tmdbId, saisons: r.film.saisons } });
  ligne.saisons = reponse?.saisons ?? [];
  ligne.erreurSaisons = reponse?.etat === 'erreur' ? messageErreur(reponse.motif) : null;
  rendre();
}

/** @param {Ligne} ligne */
function blocSaisons(ligne) {
  const r = /** @type {any} */ (ligne.resultat);
  const enfants = [];
  if (r.saison) {
    const s = r.saison;
    const libelle = t(s.source === 'tmdb' ? 'noteSaisonTmdb' : 'noteSaisonImdb', String(s.saison), formaterNote(s.note, LANGUE));
    enfants.push(creer('p', { class: 'film__saison' }, [creer('span', { texte: t('saisonVue', String(s.saison)) }), pastilleSaison(s.note, libelle)]));
  }
  if (r.film.saisons > 1 || (r.film.saisons === 1 && !r.saison)) {
    const id = `saisons-${ligne.id}`;
    enfants.push(
      creer('button', { class: 'ui-btn ui-btn--outline ui-btn--sm film__bouton-saisons', 'data-cle': `${ligne.id}:saisons`, type: 'button', 'aria-expanded': String(Boolean(ligne.saisonsOuvertes)), 'aria-controls': id, onclick: () => basculerSaisons(ligne) }, [
        creer('span', { texte: t(ligne.saisonsOuvertes ? 'masquerSaisons' : 'notesParSaison') }),
        icone('#i-chevron'),
      ]),
    );
    if (ligne.saisonsOuvertes) {
      let contenu;
      if (ligne.saisons === 'chargement' || !ligne.saisons) contenu = [creer('li', { class: 'saisons__etat', texte: t('chargementSaisons') })];
      else if (!ligne.saisons.length) contenu = [creer('li', { class: 'saisons__etat', texte: ligne.erreurSaisons ?? t('aucuneSaison') })];
      else contenu = ligne.saisons.map(ligneSaison);
      enfants.push(creer('ul', { class: 'saisons', id, 'aria-live': 'polite' }, contenu));
    }
  }
  return enfants.length ? creer('div', { class: 'film__series' }, enfants) : null;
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
    ? creer('a', { 'data-cle': `${ligne.id}:titre`, href: film.lien, target: '_blank', rel: 'noopener noreferrer', texte: ligne.demande.titre })
    : document.createTextNode(ligne.demande.titre);

  const actions = creer('div', { class: 'film__actions' }, [
    ligne.demande.reperable && etat.onglet
      ? creer('button', { class: 'ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm film__reperer', 'data-cle': `${ligne.id}:reperer`, type: 'button', 'aria-label': t('reperer', ligne.demande.titre), title: t('reperer', ligne.demande.titre), onclick: () => reperer(ligne.demande.index) }, [icone('#i-viser')])
      : null,
    pastille(ligne),
  ]);

  const enfants = [affiche, creer('div', { class: 'film__texte' }, [creer('p', { class: 'film__titre' }, [titre]), creer('p', { class: 'film__meta', texte: meta(ligne) })]), actions];

  if (r?.etat === 'trouve' && r.film.type === 'serie') {
    const bloc = blocSaisons(ligne);
    if (bloc) enfants.push(bloc);
  }

  if (r?.etat === 'incertain') {
    // Film et série mêlés : le type est écrit dans chaque choix.
    const melange = r.candidats.some((/** @type {any} */ c) => c.type === 'serie');
    const choix = r.candidats.map((/** @type {any} */ c, /** @type {number} */ i) => {
      const base = c.annee ? `${c.titre} (${c.annee})` : c.titre;
      const nom = melange ? `${base} · ${t(c.type === 'serie' ? 'serie' : 'film')}` : base;
      return creer('li', {}, [
        creer('button', { class: 'ui-btn ui-btn--outline ui-btn--sm', 'data-cle': `${ligne.id}:choix${i}`, type: 'button', 'aria-label': t('choisirCandidat', nom), onclick: () => retenir(ligne, c) }, [creer('span', { texte: nom })]),
      ]);
    });
    enfants.push(creer('ul', { class: 'candidats' }, choix));
  }
  return creer('li', { class: `film${r?.etat === 'incertain' ? ' film--incertain' : ''}`, 'data-ligne': ligne.id }, enfants);
}

/**
 * Film ou série : d'après le résultat s'il est trouvé, sinon d'après la page ; null si on ne sait pas.
 * @param {Ligne} ligne
 */
function typeDe(ligne) {
  const r = ligne.resultat;
  if (r?.etat === 'trouve') return r.film.type === 'serie' ? 'serie' : 'film';
  return ligne.demande.type === 'serie' || ligne.demande.type === 'film' ? ligne.demande.type : null;
}

/** Onglets Tout · Films · Séries, avec leur nombre. @param {Ligne[]} affichables */
function rendreTypes(affichables) {
  const n = { tout: affichables.length, film: 0, serie: 0 };
  for (const l of affichables) {
    const ty = typeDe(l);
    if (ty) n[ty]++;
  }
  const noms = { tout: t('typeTout'), film: t('typeFilms'), serie: t('typeSeries') };
  for (const b of document.querySelectorAll('[data-type]')) {
    const ty = /** @type {'tout' | 'film' | 'serie'} */ (/** @type {HTMLElement} */ (b).dataset.type);
    b.textContent = `${noms[ty]} ${n[ty]}`;
    b.setAttribute('aria-checked', String(ty === etat.type));
  }
  // Inutile sans séries (réglage désactivé).
  $('types').hidden = !etat.series || !affichables.length;
}

/** Liste vide : le message parle de ce que montre l’onglet. @param {Ligne[]} affichables */
function messageSansResultat(affichables) {
  const duType = affichables.filter((l) => etat.type === 'tout' || typeDe(l) === etat.type);
  if (!duType.length) return t(etat.type === 'serie' ? 'aucuneSerie' : 'aucunFilmType');
  const series = duType.filter((l) => typeDe(l) === 'serie').length;
  const cle = !series ? 'aucunAuDessus' : etat.type === 'serie' ? 'aucuneSerieAuDessus' : 'aucunTitreAuDessus';
  return t(cle, String(etat.filtre));
}

function rendre() {
  // La liste est reconstruite : retenir la commande qui avait le clavier pour l’y replacer.
  const actif = document.activeElement;
  const garde = actif instanceof HTMLElement && $('liste').contains(actif) ? actif.dataset.cle : undefined;
  // Séries exclues par le réglage : ni affichées, ni comptées.
  const affichables = etat.lignes.filter((l) => !nonReconnue(l) && !l.resultat?.horsReglage);
  rendreTypes(affichables);
  const visibles = affichables
    .filter((l) => etat.type === 'tout' || typeDe(l) === etat.type)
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
  if (garde) replacerClavier(garde);
  const enAttente = etat.lignes.some((l) => !l.resultat);
  $('aucun-au-dessus').hidden = Boolean(visibles.length) || enAttente || !affichables.length || (!etat.filtre && etat.type === 'tout');
  $('aucun-au-dessus').textContent = messageSansResultat(affichables);

  const inconnus = etat.lignes.filter(nonReconnue);
  const bloc = $('non-reconnus');
  bloc.hidden = !inconnus.length;
  // Des titres ont été lus mais aucun n’est reconnu : la liste le dit elle-même, sans « Aucun film ».
  const toutInconnu = !enAttente && !affichables.length && inconnus.length > 0;
  if (toutInconnu) /** @type {HTMLDetailsElement} */ (bloc).open = true;
  if (etat.lignes.length) $('outils').hidden = toutInconnu;
  $('non-reconnus-resume').textContent = toutInconnu ? t('titresNonReconnus') : inconnus.length === 1 ? t('unNonReconnu') : t('nonReconnus', String(inconnus.length));
  const seuleOmdb = etat.mode === 'omdb';
  $('non-reconnus-aide').textContent = [t('nonReconnusAide', seuleOmdb ? 'OMDb' : 'TMDB'), seuleOmdb ? t('ajouterCleTmdb') : ''].filter(Boolean).join(' ');
  $('non-reconnus-liste').replaceChildren(
    ...inconnus.map((l) => {
      const nom = l.demande.annee ? `${l.demande.titre} (${l.demande.annee})` : l.demande.titre;
      const li = creer('li', {}, [creer('span', { texte: nom })]);
      if (l.demande.reperable && etat.onglet) {
        li.append(creer('button', { class: 'ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm', type: 'button', 'aria-label': t('reperer', l.demande.titre), title: t('reperer', l.demande.titre), onclick: () => reperer(l.demande.index) }, [icone('#i-viser')]));
      }
      return li;
    }),
  );
  if (!enAttente && !affichables.length && !inconnus.length) afficherVide('aucunFilm');

  const erreur = etat.lignes.find((l) => l.resultat?.etat === 'erreur');
  afficherAlerte(erreur ? messageErreur(erreur.resultat.motif) : null);
}

/**
 * Redonne le clavier à la même commande ; si elle a disparu (choix fait), au lien du titre, sinon à la ligne.
 * @param {string} cle « numéro de ligne:commande »
 */
function replacerClavier(cle) {
  const [id] = cle.split(':');
  const ligne = /** @type {HTMLElement | null} */ ($('liste').querySelector(`[data-ligne="${id}"]`));
  if (!ligne) return $('filtre').focus();
  let cible = /** @type {HTMLElement | null} */ (ligne.querySelector(`[data-cle="${cle}"]`)) ?? ligne.querySelector('a[href]');
  if (!cible) {
    ligne.tabIndex = -1;
    ligne.dataset.cle = cle;
    cible = ligne;
  }
  cible.focus();
}

/**
 * @param {Ligne} ligne
 * @param {any} candidat
 */
async function retenir(ligne, candidat) {
  ligne.resultat = null;
  rendre();
  ligne.resultat = await envoyer({ type: 'retenir', demande: demandePure(ligne.demande), candidat, tabId: etat.onglet?.id });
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
  $('pied').textContent = info.mode === 'tmdb' ? t('sourcesPied') : info.mode ? t('quotaPied', ecrireEntier(info.quota), ecrireEntier(info.limite)) : '';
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
    const [retour] = await chrome.scripting.executeScript({
      target: { tabId: onglet.id },
      func: () => ({ films: globalThis.__verdict?.detecterPourPopup() ?? [], pastilles: Boolean(globalThis.__verdictPastilles) }),
    });
    const r = retour?.result;
    // Ancien format (tests, onglet simulé) : un simple tableau.
    if (Array.isArray(r)) return { demandes: r, pastilles: false };
    etat.pastillesPosees = Boolean(r?.pastilles);
    return { demandes: Array.isArray(r?.films) ? r.films : [], pastilles: etat.pastillesPosees };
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

function activerPastilles() {
  const o = etat.onglet;
  if (!o) return;
  const demande = { origine: o.origine, tabId: o.id, anciens: etat.anciens, temps: Date.now() };
  // Tout part dans le même geste, sans rien attendre : la demande d'autorisation exige un clic récent,
  // et Brave peut fermer le popup dès qu'elle s'affiche.
  // 1. Autorisation durable, pour les visites suivantes (le service worker termine sur permissions.onAdded).
  chrome.storage.session.set({ enAttente: demande });
  const autorisation = chrome.permissions.request({ origins: [motifOrigine(o.origine)] });
  // 2. Pastilles tout de suite sur cette page, par activeTab : aucune autorisation requise.
  envoyer({ type: 'afficher-pastilles', tabId: o.id });
  cocherMode('pastilles');
  $('proposition').hidden = true;
  afficherSiteActuel();
  autorisation.then(
    (accorde) => {
      if (accorde) return envoyer({ type: 'activer-pastilles', ...demande }).then(() => afficherSiteActuel());
      chrome.storage.session.remove('enAttente');
      afficherSiteActuel();
    },
    () => afficherSiteActuel(),
  );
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
  afficherSiteActuel();
}

/**
 * Ligne affichée dans un seul cas : pastilles posées pour cette visite, sans autorisation durable
 * (fenêtre de Brave refusée ou fermée). Le lien redemande l'accès pour les garder sur ce site.
 */
async function afficherSiteActuel() {
  const o = etat.onglet;
  if (!o) return;
  const enPastilles = document.querySelector('[data-mode="pastilles"]')?.getAttribute('aria-checked') === 'true';
  const sites = await lireSites();
  const autorise = sites[o.origine] === 'pastilles' && (await chrome.permissions.contains({ origins: [motifOrigine(o.origine)] }).catch(() => false));
  const large = sites[o.origine] !== 'liste' && (await chrome.permissions.contains({ origins: [...TOUS_LES_SITES] }).catch(() => false));
  $('site-actuel').hidden = !enPastilles || autorise || large;
}

/** @param {{ modeDefaut: string, tousLesSites: boolean }} reglages */
async function preparerModes(reglages) {
  const o = etat.onglet;
  if (!o) return;
  const sites = await lireSites();
  const large = reglages.tousLesSites && (await chrome.permissions.contains({ origins: [...TOUS_LES_SITES] }));
  const pastilles = etat.pastillesPosees || sites[o.origine] === 'pastilles' || (large && sites[o.origine] !== 'liste');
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
  const anciens = autresDomaines(sites, o.origine, globalThis.__verdict.cleSite);
  etat.anciens = anciens;
  $('site-actuel-action').addEventListener('click', activerPastilles);
  afficherSiteActuel();
  if (pastilles) return;
  if (anciens.length) {
    $('proposition-texte').textContent = t('nouveauDomaine', hoteDe(anciens[0]));
    $('proposition-action').textContent = t('activerIci');
  } else if (reglages.modeDefaut === 'pastilles' && !(o.origine in sites)) {
    $('proposition-texte').textContent = t('proposerPastilles');
    $('proposition-action').textContent = t('activerPastilles');
  } else return;
  $('proposition').hidden = false;
  $('proposition-action').addEventListener('click', activerPastilles);
  afficherSiteActuel();
}

/* ---------- Démarrage ---------- */

/**
 * Brave et Chrome gardent la version installée d'une extension non empaquetée tant qu'on ne la recharge
 * pas, mais le popup est relu sur le disque : nouvelles pages, ancien service worker, anciens textes.
 * Le popup compare les deux versions et propose de recharger.
 */
async function verifierVersion() {
  const ecart = await versionPerimee();
  if (!ecart) return false;
  $('mise-a-jour-texte').textContent = t('versionPerimee', ecart.chargee, ecart.disque);
  $('recharger').addEventListener('click', () => chrome.runtime.reload());
  $('mise-a-jour').hidden = false;
  return true;
}

/** Ligne discrète « Verdict X est disponible » au-dessus du pied (spec 006). */
async function nouvelleVersion() {
  const nouvelle = await envoyer({ type: 'mise-a-jour' }).catch(() => null);
  if (!nouvelle?.version) return;
  const lien = /** @type {HTMLAnchorElement} */ ($('nouvelle-version-lien'));
  lien.textContent = t('nouvelleVersion', nouvelle.version);
  lien.href = nouvelle.url;
  $('nouvelle-version').hidden = false;
}

async function demarrer() {
  await chargerTextes();
  traduirePage();
  await verifierVersion();
  nouvelleVersion();
  const ouvrirOptions = () => chrome.runtime.openOptionsPage();
  $('bouton-options').addEventListener('click', ouvrirOptions);
  $('lien-options').addEventListener('click', ouvrirOptions);
  $('vide-action').addEventListener('click', ouvrirOptions);

  const reglages = await lireReglages(chrome.storage.local);
  etat.seuils = reglages.seuils;
  const { filtre = 0, filtreType = 'tout' } = await chrome.storage.local.get(['filtre', 'filtreType']);
  etat.filtre = Number(filtre) || 0;
  etat.series = reglages.series;
  etat.anilist = reglages.anilist;
  etat.type = reglages.series && (filtreType === 'film' || filtreType === 'serie') ? filtreType : 'tout';
  for (const b of document.querySelectorAll('[data-type]')) {
    b.addEventListener('click', () => {
      etat.type = /** @type {any} */ (/** @type {HTMLElement} */ (b).dataset.type);
      chrome.storage.local.set({ filtreType: etat.type });
      rendre();
    });
  }
  const select = /** @type {HTMLSelectElement} */ ($('filtre'));
  select.value = String(etat.filtre);
  select.addEventListener('change', () => {
    etat.filtre = Number(select.value);
    chrome.storage.local.set({ filtre: etat.filtre });
    rendre();
  });

  const info = await afficherPied();
  // Sans clé, seuls les animés ont une note (AniList, spec 007).
  const sansCle = !info.mode;
  if (sansCle && !reglages.anilist) return afficherVide('sansCle');

  const selection = await lireSelectionEnAttente();
  let demandes;
  if (selection) {
    if (sansCle) return afficherVide('sansCle');
    demandes = [selection];
    // Le titre demandé est toujours montré : les filtres mémorisés ne s’appliquent pas à lui (et restent enregistrés).
    etat.filtre = 0;
    etat.type = 'tout';
    select.value = '0';
    $('compte').textContent = t('selectionCherchee');
  } else {
    const page = await lirePage();
    if (!page || !etat.onglet) return afficherVide('pageInterdite');
    await preparerModes(reglages);
    demandes = page.demandes;
    if (sansCle) {
      demandes = demandes.filter((/** @type {any} */ d) => d.type === 'anime');
      if (!demandes.length) return afficherVide('sansCle');
    }
  }
  if (!demandes.length) return afficherVide('aucunFilm');

  const compter = () => {
    if (selection || !etat.onglet) return;
    const n = etat.lignes.filter((l) => !nonReconnue(l) && !l.resultat?.horsReglage).length;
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
