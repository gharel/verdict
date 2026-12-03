// Service worker : seul endroit qui appelle le réseau et lit les clés (AGENTS.md, Règles).
import { ErreurVerdict } from '../shared/erreurs.js';
import { modeSources } from '../shared/cles.js';
import { creerCache, cleDemande, DUREES } from '../shared/cache.js';
import { creerQuota } from '../shared/quota.js';
import { lireSelection } from '../shared/titres.js';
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

chrome.runtime.onMessage.addListener((message, expediteur, repondre) => {
  // Seules les pages de l'extension (popup, options) parlent au service worker, jamais un script de page.
  if (expediteur.id !== chrome.runtime.id || !expediteur.url?.startsWith(chrome.runtime.getURL(''))) return false;
  const actions = {
    chercher: () => chercher(message.demande),
    retenir: () => retenir(message.demande, message.candidat),
    tester: () => tester(message.source, message.cle),
    etat: () => etat(),
    'vider-cache': () => cache.vider(),
  };
  const action = actions[/** @type {keyof typeof actions} */ (message?.type)];
  if (!action) return false;
  action().then(repondre, () => repondre({ etat: 'erreur', motif: 'inconnu' }));
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU, title: chrome.i18n.getMessage('menuChercher'), contexts: ['selection'] });
  });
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
