// Service worker : seul endroit qui appelle le réseau et lit les clés (AGENTS.md, Règles).
import { ErreurVerdict } from '../shared/erreurs.js';
import { modeSources } from '../shared/cles.js';
import { creerCache, cleDemande, DUREES } from '../shared/cache.js';
import { creerQuota } from '../shared/quota.js';
import { lireSelection } from '../shared/titres.js';
import { lireReglages } from '../shared/reglages.js';
import { FICHIERS_PASTILLES, ID_SCRIPT, motifOrigine, scriptsPastilles } from '../shared/pastilles.js';
import { clientOmdb, clientTmdb } from './sources.js';
import { rechercher } from './recherche.js';

const stockage = chrome.storage.local;
const cache = creerCache({ stockage });
const quota = creerQuota({ stockage });
const MENU = 'chercher-la-note';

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
  };
}

/** @param {import('./recherche.js').Demande} demande */
async function chercher(demande) {
  const cles = await lireCles();
  const mode = modeSources(cles);
  if (!mode) return { etat: 'erreur', motif: 'sans-cle' };
  try {
    return await cache.obtenir(cleDemande(demande, mode), () => rechercher(demande, clients(cles)));
  } catch (e) {
    return { etat: 'erreur', motif: motif(e) };
  }
}

/**
 * L'utilisateur choisit un candidat pour un titre incertain : le choix est gardé pour ce titre.
 * @param {import('./recherche.js').Demande} demande
 * @param {import('./recherche.js').Candidat} candidat
 */
async function retenir(demande, candidat) {
  const cles = await lireCles();
  const mode = modeSources(cles);
  if (!mode) return { etat: 'erreur', motif: 'sans-cle' };
  try {
    const precis = candidat.source === 'tmdb' ? { tmdbId: Number(candidat.id) } : { imdbId: String(candidat.id) };
    const resultat = await rechercher(precis, clients(cles));
    if (resultat.etat === 'trouve') await cache.ecrire(cleDemande(demande, mode), resultat, DUREES.trouve);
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
  catalogue ??= fetch(chrome.runtime.getURL('_locales/fr/messages.json')).then((r) => r.json()).catch(() => ({}));
  return catalogue;
}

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
      retenir: () => retenir(message.demande, message.candidat),
      tester: () => tester(message.source, message.cle),
      etat: () => etat(),
      'vider-cache': () => cache.vider(),
      synchroniser: () => synchroniser(),
      'activer-pastilles': () => activerPastilles(message),
      // Pastilles sur l'onglet ouvert grâce à activeTab, même sans autorisation durable.
      'afficher-pastilles': () =>
        chrome.scripting.executeScript({ target: { tabId: message.tabId }, files: [...FICHIERS_PASTILLES] }).then(
          () => ({ ok: true }),
          (e) => ({ ok: false, motif: e instanceof Error ? e.message : String(e) }),
        ),
      textes: () => textes(),
    });
  }
  const action = actions[message?.type];
  if (!action) return false;
  action().then(repondre, () => repondre({ etat: 'erreur', motif: 'inconnu' }));
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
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
