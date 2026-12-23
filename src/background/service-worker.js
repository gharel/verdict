// Service worker : seul endroit qui appelle le réseau et lit les clés (AGENTS.md, Règles).
import { ErreurVerdict } from '../shared/erreurs.js';
import { modeSources } from '../shared/cles.js';
import { creerCache, cleAnime, cleDemande, cleSaison, dureeAnime, DUREES } from '../shared/cache.js';
import { creerQuota } from '../shared/quota.js';
import { lireSelection } from '../shared/titres.js';
import { lireReglages } from '../shared/reglages.js';
import { langue } from '../shared/i18n.js';
import { FICHIERS_PASTILLES, ID_SCRIPT, motifOrigine, scriptsPastilles } from '../shared/pastilles.js';
import { clientOmdb, clientTmdb } from './sources.js';
import { noteSaison, rechercher } from './recherche.js';
import { animeParId, chercherAnime, clientAnilist } from './anilist.js';
import { doitVerifier, lireRelease, nouvelleVersion, URL_DERNIERE } from '../shared/mise-a-jour.js';

const stockage = chrome.storage.local;
const cache = creerCache({ stockage });
const quota = creerQuota({ stockage });
const MENU = 'chercher-la-note';
/** Un seul client pour tout le service worker : les demandes simultanées partent ensemble (spec 007). */
const anilist = clientAnilist(fetch.bind(globalThis));

/** @returns {Promise<{ omdb?: string, tmdb?: string }>} */
async function lireCles() {
  const { cles } = await stockage.get('cles');
  return cles ?? {};
}

/** @param {{ omdb?: string, tmdb?: string }} cles */
function clients(cles) {
  return {
    tmdb: cles.tmdb?.trim() ? clientTmdb(cles.tmdb, fetch.bind(globalThis)) : null,
    omdb: cles.omdb?.trim() ? clientOmdb(cles.omdb, fetch.bind(globalThis), quota) : null,
  };
}

/** @param {unknown} e */
function motif(e) {
  if (e instanceof ErreurVerdict) return e.motif;
  console.warn('Verdict : erreur inattendue', e instanceof Error ? e.name : typeof e);
  return 'inconnu';
}

/** Ne garde que les champs attendus d'une demande venue d'une page. @param {any} d */
function nettoyer(d) {
  const chaine = (v) => (typeof v === 'string' ? v.slice(0, 200) : undefined);
  return {
    titre: chaine(d?.titre),
    titreOriginal: chaine(d?.titreOriginal),
    autresTitres: Array.isArray(d?.autresTitres) ? d.autresTitres.slice(0, 5).map(chaine).filter(Boolean) : undefined,
    annee: Number.isInteger(d?.annee) ? d.annee : undefined,
    imdbId: typeof d?.imdbId === 'string' && /^tt\d{5,10}$/.test(d.imdbId) ? d.imdbId : undefined,
    type: ['film', 'serie', 'anime', 'inconnu'].includes(d?.type) ? d.type : undefined,
    saison: Number.isInteger(d?.saison) && d.saison > 0 && d.saison < 100 ? d.saison : undefined,
  };
}

/**
 * Type réellement cherché : sans le réglage « Inclure les séries », un type inconnu est un film
 * et une série n'est pas cherchée (spec 005).
 * @param {import('./recherche.js').Demande} demande
 * @param {boolean} series
 */
function typeCherche(demande, series) {
  if (series) return demande.type ?? 'film';
  return demande.type === 'serie' ? null : 'film';
}

/**
 * Note d'une saison, gardée 7 jours (1 jour si la saison est en cours).
 * @param {{ imdbId?: string | null, tmdbId?: number | null }} serie
 * @param {number} numero
 * @param {{ omdb?: string, tmdb?: string }} cles
 * @param {string} mode
 */
async function saison(serie, numero, cles, mode) {
  const cle = cleSaison(serie, numero, mode);
  const garde = await cache.lire(cle);
  if (garde) return garde.note === undefined ? null : garde;
  const n = await noteSaison(serie, numero, clients(cles));
  await cache.ecrire(cle, n ?? { saison: numero }, n && !n.enCours ? DUREES.trouve : DUREES.introuvable);
  return n;
}

/**
 * Animé sur AniList, gardé 7 jours (1 jour s'il est en cours de diffusion ou introuvable).
 * @param {{ titre?: string, autresTitres?: string[], annee?: number, saison?: number }} demande
 */
function anime(demande) {
  return cache.obtenir(cleAnime(demande), () => chercherAnime(demande, anilist), dureeAnime);
}

/** @param {any} demande */
async function chercher(demande) {
  const { series, anilist: avecAnilist } = await lireReglages(stockage);
  /** @type {any} */
  let parAnilist = null;
  if (demande.type === 'anime') {
    if (avecAnilist) {
      try {
        parAnilist = await anime(demande);
        if (parAnilist.etat !== 'introuvable') return parAnilist;
      } catch (e) {
        parAnilist = { etat: 'erreur', motif: motif(e) };
      }
    }
    // Repli : l'animé est cherché comme une série sur IMDb et TMDB.
    demande = { ...demande, type: 'serie' };
  }
  const cles = await lireCles();
  const mode = modeSources(cles);
  if (!mode) return parAnilist ?? { etat: 'erreur', motif: 'sans-cle' };
  const type = typeCherche(demande, series);
  if (!type) return parAnilist ?? { etat: 'introuvable', horsReglage: true };
  const { saison: numero, ...sansSaison } = demande;
  const precise = { ...sansSaison, type };
  try {
    const r = await cache.obtenir(cleDemande(precise, mode), () => rechercher(precise, clients(cles)));
    if (r.etat === 'trouve' && r.film.animeJaponais && avecAnilist && !parAnilist) {
      // Reconnu par TMDB ou OMDb comme animation japonaise : la note d'AniList, si la fiche est sûre.
      const titres = [r.film.titreOriginal, demande.titre, demande.titreOriginal].filter(Boolean);
      const a = await anime({ titre: r.film.titre, autresTitres: titres, annee: numero ? undefined : r.film.annee ?? undefined, saison: numero }).catch(() => null);
      if (a?.etat === 'trouve') return a;
    }
    if (r.etat !== 'trouve' || r.film.type !== 'serie' || !numero) return r;
    // Saison vue sur la page : sa note accompagne la note globale.
    const n = await saison(r.film, numero, cles, mode).catch(() => null);
    return n ? { ...r, saison: n } : r;
  } catch (e) {
    return { etat: 'erreur', motif: motif(e) };
  }
}

/**
 * Notes de toutes les saisons d'une série, à la demande du popup (par lots de quatre).
 * @param {{ imdbId?: string | null, tmdbId?: number | null, saisons?: number | null }} serie
 */
async function saisons(serie) {
  const cles = await lireCles();
  const mode = modeSources(cles);
  if (!mode) return { etat: 'erreur', motif: 'sans-cle' };
  const total = Math.min(Number(serie?.saisons) || 0, 60);
  const notes = [];
  try {
    for (let debut = 1; debut <= total; debut += 4) {
      const lot = [];
      for (let n = debut; n < debut + 4 && n <= total; n++) lot.push(saison(serie, n, cles, mode));
      notes.push(...(await Promise.all(lot)));
    }
    return { etat: 'ok', saisons: notes.filter(Boolean) };
  } catch (e) {
    return { etat: 'erreur', motif: motif(e), saisons: notes.filter(Boolean) };
  }
}

/**
 * L'utilisateur choisit un candidat pour un titre incertain : le choix est gardé pour ce titre.
 * @param {import('./recherche.js').Demande} demande
 * @param {import('./recherche.js').Candidat} candidat
 */
async function retenir(demande, candidat) {
  if (candidat?.source === 'anilist') {
    try {
      const r = await animeParId(Number(candidat.id), demande.saison, anilist);
      if (r.etat === 'trouve') await cache.ecrire(cleAnime(demande), r, dureeAnime(r));
      return r;
    } catch (e) {
      return { etat: 'erreur', motif: motif(e) };
    }
  }
  // Animé cherché en repli comme une série : même clé de cache que dans chercher().
  if (demande.type === 'anime') demande = { ...demande, type: 'serie' };
  const cles = await lireCles();
  const mode = modeSources(cles);
  if (!mode) return { etat: 'erreur', motif: 'sans-cle' };
  try {
    const type = candidat.type === 'serie' ? 'serie' : 'film';
    const precis = candidat.source === 'tmdb' ? { tmdbId: Number(candidat.id), type } : { imdbId: String(candidat.id), type };
    const resultat = await rechercher(precis, clients(cles));
    const { series } = await lireReglages(stockage);
    const { saison: _s, ...sansSaison } = demande;
    const cherche = { ...sansSaison, type: typeCherche(demande, series) ?? 'film' };
    if (resultat.etat === 'trouve') await cache.ecrire(cleDemande(cherche, mode), resultat, DUREES.trouve);
    return resultat;
  } catch (e) {
    return { etat: 'erreur', motif: motif(e) };
  }
}

/**
 * @param {'omdb' | 'tmdb'} source
 * @param {string} cle
 */
async function tester(source, cle) {
  try {
    if (!cle?.trim()) return { ok: false, motif: `cle-${source}` };
    if (source === 'omdb') await clientOmdb(cle, fetch.bind(globalThis), quota).tester();
    else await clientTmdb(cle, fetch.bind(globalThis)).tester();
    return { ok: true };
  } catch (e) {
    return { ok: false, motif: motif(e) };
  }
}

async function etat() {
  const cles = await lireCles();
  return {
    mode: modeSources(cles),
    quota: await quota.lire(),
    limite: quota.limite,
    films: await cache.compter(),
  };
}

/* ---------- Mode pastilles : scripts enregistrés pour les sites autorisés (spec 003) ---------- */

let synchronisation = Promise.resolve();

function synchroniser() {
  synchronisation = synchronisation.then(async () => {
    const { sites = {} } = await stockage.get('sites');
    const { tousLesSites } = await lireReglages(stockage);
    const { origins = [] } = await chrome.permissions.getAll();
    const { matches, excludeMatches } = scriptsPastilles({ sites, tousLesSites, accordees: origins });
    const existants = await chrome.scripting.getRegisteredContentScripts({ ids: [ID_SCRIPT] });
    if (!matches.length) {
      if (existants.length) await chrome.scripting.unregisterContentScripts({ ids: [ID_SCRIPT] });
      return;
    }
    const script = { id: ID_SCRIPT, matches, excludeMatches, js: [...FICHIERS_PASTILLES], runAt: /** @type {const} */ ('document_idle') };
    if (existants.length) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  }).catch((e) => console.warn('Verdict : scripts de pastilles non enregistrés', e instanceof Error ? e.message : e));
  return synchronisation;
}

/**
 * Fin de l'activation des pastilles, faite ici et non dans le popup : Brave ferme le popup
 * dès que la demande d'autorisation s'affiche, ce qui coupait la suite (spec 003).
 * @param {{ origine: string, tabId?: number, anciens?: string[] }} demande
 */
async function activerPastilles({ origine, tabId, anciens = [] }) {
  if (!(await chrome.permissions.contains({ origins: [motifOrigine(origine)] }))) return { ok: false };
  const { sites = {} } = await stockage.get('sites');
  for (const a of anciens) delete sites[a];
  sites[origine] = 'pastilles';
  await stockage.set({ sites });
  await chrome.storage.session.remove('enAttente');
  const aRetirer = anciens.filter((a) => a !== origine).map(motifOrigine);
  if (aRetirer.length) await chrome.permissions.remove({ origins: aRetirer }).catch(() => {});
  await synchroniser();
  if (typeof tabId === 'number') {
    // Pastilles tout de suite dans l'onglet ouvert, sans recharger la page.
    await chrome.scripting.executeScript({ target: { tabId }, files: [...FICHIERS_PASTILLES] }).catch(() => {});
  }
  return { ok: true };
}

chrome.permissions.onAdded.addListener(async () => {
  const { enAttente } = await chrome.storage.session.get('enAttente');
  if (enAttente?.origine && Date.now() - enAttente.temps < 5 * 60 * 1000) await activerPastilles(enAttente);
  else synchroniser();
});
chrome.permissions.onRemoved.addListener(() => synchroniser());
chrome.storage.onChanged.addListener((changements, zone) => {
  if (zone === 'local' && ('sites' in changements || 'tousLesSites' in changements)) synchroniser();
});
chrome.runtime.onStartup.addListener(() => synchroniser());

/** Catalogue des textes, lu dans le paquet : secours quand le navigateur sert un catalogue périmé. */
let catalogue = null;
function textes() {
  catalogue ??= fetch(chrome.runtime.getURL(`_locales/${langue()}/messages.json`)).then((r) => r.json()).catch(() => ({}));
  return catalogue;
}

/* ---------- Nouvelle version (spec 006) ---------- */

const ALARME_MAJ = 'mise-a-jour';

/**
 * Interroge GitHub au plus une fois par 24 h (ou tout de suite si `force`). Silencieux en cas d'échec.
 * @param {boolean} [force]
 */
async function verifierMiseAJour(force = false) {
  const etat = await chrome.storage.local.get(['verifierMaj', 'majVerifieeLe']);
  if (etat.verifierMaj === false || (!force && !doitVerifier(etat, Date.now()))) return;
  await chrome.storage.local.set({ majVerifieeLe: Date.now() });
  try {
    const reponse = await fetch(URL_DERNIERE, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', credentials: 'omit' });
    if (!reponse.ok) return;
    await chrome.storage.local.set({ majDisponible: lireRelease(await reponse.json()) });
  } catch {
    // Hors ligne ou quota GitHub : nouvel essai au prochain réveil après 24 h.
  }
}

/** Version plus récente que celle installée, ou null. */
async function miseAJour() {
  const { verifierMaj, majDisponible } = await chrome.storage.local.get(['verifierMaj', 'majDisponible']);
  if (verifierMaj === false) return null;
  return nouvelleVersion(majDisponible, chrome.runtime.getManifest().version);
}

function programmerMiseAJour() {
  chrome.alarms.create(ALARME_MAJ, { delayInMinutes: 1, periodInMinutes: 24 * 60 });
}
chrome.alarms.onAlarm.addListener((alarme) => {
  if (alarme.name === ALARME_MAJ) verifierMiseAJour();
});
chrome.runtime.onStartup.addListener(() => {
  programmerMiseAJour();
  verifierMiseAJour();
});
chrome.storage.onChanged.addListener((changements, zone) => {
  if (zone === 'local' && changements.verifierMaj?.newValue === true) verifierMiseAJour(true);
});

/* ---------- Messages ---------- */

chrome.runtime.onMessage.addListener((message, expediteur, repondre) => {
  if (expediteur.id !== chrome.runtime.id) return false;
  const pageExtension = Boolean(expediteur.url?.startsWith(chrome.runtime.getURL('')));
  /** @type {Record<string, () => Promise<any>>} */
  const actions = {
    // Ouvert aux scripts de page (mode pastilles) : rien qui touche aux clés.
    chercher: () => chercher(pageExtension ? message.demande : nettoyer(message.demande)),
    reglages: () => lireReglages(stockage),
    textes: () => textes(),
  };
  if (pageExtension) {
    Object.assign(actions, {
      retenir: async () => {
        const r = await retenir(message.demande, message.candidat);
        // La pastille « ? » de la page devient la note tout de suite, sans rechargement.
        if (r.etat === 'trouve' && typeof message.tabId === 'number') {
          await chrome.scripting.executeScript({ target: { tabId: message.tabId }, func: () => globalThis.__verdictPastilles?.actualiser() }).catch(() => {});
        }
        return r;
      },
      tester: () => tester(message.source, message.cle),
      etat: () => etat(),
      'vider-cache': () => cache.vider(),
      synchroniser: () => synchroniser(),
      saisons: () => saisons(message.serie),
      'activer-pastilles': () => activerPastilles(message),
      // Pastilles sur l'onglet ouvert grâce à activeTab, même sans autorisation durable.
      'afficher-pastilles': () =>
        chrome.scripting.executeScript({ target: { tabId: message.tabId }, files: [...FICHIERS_PASTILLES] }).then(
          () => ({ ok: true }),
          (e) => ({ ok: false, motif: e instanceof Error ? e.message : String(e) }),
        ),
      textes: () => textes(),
      'mise-a-jour': () => miseAJour(),
    });
  }
  const action = actions[message?.type];
  if (!action) return false;
  action().then(repondre, () => repondre({ etat: 'erreur', motif: 'inconnu' }));
  return true;
});

chrome.runtime.onInstalled.addListener(({ reason } = {}) => {
  // Première installation seulement : les options s’ouvrent pour y coller une clé.
  if (reason === 'install') chrome.runtime.openOptionsPage();
  programmerMiseAJour();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU, title: chrome.i18n.getMessage('menuChercher'), contexts: ['selection'] });
  });
  synchroniser();
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== MENU) return;
  const selection = lireSelection(info.selectionText ?? '');
  if (!selection) return;
  await chrome.storage.session.set({ selection: { ...selection, temps: Date.now() } });
  try {
    await chrome.action.openPopup();
  } catch {
    // Navigateur sans openPopup depuis un menu : petite fenêtre avec le même contenu.
    await chrome.windows.create({ url: chrome.runtime.getURL('src/popup/popup.html'), type: 'popup', width: 400, height: 600 });
  }
});
