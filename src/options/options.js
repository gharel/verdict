// Options : clés (enregistrées dès qu'elles changent), test, quota OMDb, cache.
import { t, traduirePage } from '../shared/i18n.js';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {any} message */
const envoyer = (message) => chrome.runtime.sendMessage(message);
const SOURCES = /** @type {const} */ (['omdb', 'tmdb']);

/**
 * @param {'omdb' | 'tmdb'} source
 * @param {string} texte
 * @param {'ok' | 'erreur' | 'neutre'} [genre]
 */
function afficherEtat(source, texte, genre = 'neutre') {
  const el = $(`etat-${source}`);
  el.classList.toggle('etat--erreur', genre === 'erreur');
  el.replaceChildren();
  if (genre === 'ok') {
    const badge = document.createElement('span');
    badge.className = 'ui-badge ui-badge--success';
    badge.innerHTML = '<svg aria-hidden="true"><use href="#i-ok"/></svg>';
    badge.append(texte);
    el.append(badge);
  } else el.textContent = texte;
}

/** @param {string} motif @param {'omdb' | 'tmdb'} source */
function messageEchec(motif, source) {
  if (motif === `cle-${source}`) return t(source === 'omdb' ? 'cleOmdbRefusee' : 'cleTmdbRefusee');
  return t(`erreur_${motif.replace(/-/g, "_")}`);
}

/** Heure locale de minuit UTC, quand le compteur OMDb repart de zéro. */
function heureRemiseAZero() {
  const minuit = new Date();
  minuit.setUTCHours(24, 0, 0, 0);
  const h = minuit.getHours();
  const m = minuit.getMinutes();
  const espace = String.fromCharCode(0xa0); // insécable entre le nombre et « h »
  return m ? `${h}${espace}h${espace}${String(m).padStart(2, "0")}` : `${h}${espace}h`;
}

async function rafraichir() {
  const info = await envoyer({ type: 'etat' });
  $('quota-texte').textContent = t('quotaTexte', info.quota.toLocaleString('fr-FR'), info.limite.toLocaleString('fr-FR'), heureRemiseAZero());
  $('quota-jauge').style.width = `${Math.min(100, (info.quota / info.limite) * 100)}%`;
  $('cache-texte').textContent = info.films ? t('cacheTexte', info.films.toLocaleString('fr-FR')) : t('cacheVide');
  /** @type {HTMLButtonElement} */ ($('vider')).disabled = !info.films;
}

/** @param {'omdb' | 'tmdb'} source */
async function tester(source) {
  const champ = /** @type {HTMLInputElement} */ ($(`cle-${source}`));
  afficherEtat(source, t('testEnCours'));
  const r = await envoyer({ type: 'tester', source, cle: champ.value });
  if (r.ok) afficherEtat(source, t('cleValide'), 'ok');
  else afficherEtat(source, messageEchec(r.motif, source), 'erreur');
  rafraichir();
}

async function demarrer() {
  traduirePage();
  document.title = t('titreOptions');
  $('version').textContent = t('version', chrome.runtime.getManifest().version);

  const { cles = {} } = await chrome.storage.local.get('cles');
  for (const source of SOURCES) {
    const champ = /** @type {HTMLInputElement} */ ($(`cle-${source}`));
    champ.value = cles[source] ?? '';
    let minuteur = 0;
    champ.addEventListener('input', () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(async () => {
        const { cles: actuelles = {} } = await chrome.storage.local.get('cles');
        await chrome.storage.local.set({ cles: { ...actuelles, [source]: champ.value.trim() } });
        afficherEtat(source, champ.value.trim() ? t('cleEnregistree') : '');
      }, 300);
    });
    champ.addEventListener('change', () => {
      if (champ.value.trim()) tester(source);
    });
  }
  for (const bouton of document.querySelectorAll('[data-tester]')) {
    bouton.addEventListener('click', () => tester(/** @type {'omdb' | 'tmdb'} */ (/** @type {HTMLElement} */ (bouton).dataset.tester)));
  }
  $('vider').addEventListener('click', async () => {
    await envoyer({ type: 'vider-cache' });
    rafraichir();
  });
  rafraichir();
}

demarrer();
