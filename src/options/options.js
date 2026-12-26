// Options : clés (enregistrées dès qu'elles changent), test, quota OMDb, cache.
import '../content/detection.js'; // fonctions pures de __verdict (cleSite, sites)
import { chargerTextes, t, traduirePage, ecrireEntier, langue } from '../shared/i18n.js';
import { validerSeuils } from '../shared/notes.js';
import { lireReglages } from '../shared/reglages.js';
import { versionPerimee } from '../shared/version.js';
import { TOUS_LES_SITES, motifOrigine, origineDepuisSaisie } from '../shared/pastilles.js';
import { ouvrirNotes } from './notes.js';
import { NOTES, NOTES_EN } from './notes-version.js';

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
  if (langue() === 'en') return minuit.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const h = minuit.getHours();
  const m = minuit.getMinutes();
  const espace = String.fromCharCode(0xa0); // insécable entre le nombre et « h »
  return m ? `${h}${espace}h${espace}${String(m).padStart(2, "0")}` : `${h}${espace}h`;
}

async function rafraichir() {
  const info = await envoyer({ type: 'etat' });
  $('quota-texte').textContent = t('quotaTexte', ecrireEntier(info.quota), ecrireEntier(info.limite), heureRemiseAZero());
  $('quota-jauge').style.width = `${Math.min(100, (info.quota / info.limite) * 100)}%`;
  $('cache-texte').textContent = !info.films ? t('cacheVide') : info.films === 1 ? t('cacheTexteUn') : t('cacheTexte', ecrireEntier(info.films));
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

/** Bandeau « Verdict X est disponible » (spec 006). */
async function afficherNouvelleVersion() {
  const nouvelle = await envoyer({ type: 'mise-a-jour' }).catch(() => null);
  if (!nouvelle?.version) return;
  $('nouvelle-version-texte').textContent = t('nouvelleVersion', nouvelle.version);
  /** @type {HTMLAnchorElement} */ ($('nouvelle-version-lien')).href = nouvelle.url;
  $('nouvelle-version').hidden = false;
}

/** Fenêtre commune des notes de version ; ses textes fixes sont en français, traduits ici pour un navigateur en anglais. */
function montrerNotes() {
  const anglais = langue() === 'en';
  ouvrirNotes('Verdict', anglais ? NOTES_EN : NOTES);
  const fenetre = document.querySelector('dialog.notes-version');
  if (!anglais || !fenetre) return;
  const ecrire = (selecteur, texte) => fenetre.querySelectorAll(selecteur).forEach((e) => (e.textContent = texte(e)));
  ecrire('h2', () => t('notesVersion'));
  ecrire('.notes-fermer', () => 'Close');
  ecrire('.notes-pastille', () => 'Latest version');
  ecrire('.notes-avant', () => 'Previous versions');
  fenetre.querySelector('.notes-corps')?.setAttribute('aria-label', 'What’s new in Verdict');
}

async function demarrer() {
  await chargerTextes();
  traduirePage();
  document.title = t('titreOptions');
  $('version').textContent = t('version', chrome.runtime.getManifest().version);
  $('notes-version').addEventListener('click', montrerNotes);
  const ecart = await versionPerimee();
  if (ecart) {
    $('mise-a-jour-texte').textContent = t('versionPerimee', ecart.chargee, ecart.disque);
    $('recharger').addEventListener('click', () => chrome.runtime.reload());
    $('mise-a-jour').hidden = false;
  }
  await afficherNouvelleVersion();
  const verifier = /** @type {HTMLInputElement} */ ($('verifier-maj'));
  verifier.checked = (await chrome.storage.local.get('verifierMaj')).verifierMaj !== false;
  verifier.addEventListener('change', async () => {
    await chrome.storage.local.set({ verifierMaj: verifier.checked });
    if (!verifier.checked) $('nouvelle-version').hidden = true;
  });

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
  await preparerAffichage();
  await preparerSites();
  chrome.storage.onChanged.addListener((changements, zone) => {
    if (zone === 'local' && 'sites' in changements) afficherSites();
  });
}

/* ---------- Affichage : mode par défaut, atténuer, seuils (specs 002 et 003) ---------- */

/** @param {number} n */
const ecrireNombre = (n) => (langue() === 'en' ? String(n) : String(n).replace('.', ','));

async function preparerAffichage() {
  const reglages = await lireReglages(chrome.storage.local);

  const boutons = [...document.querySelectorAll('[data-mode-defaut]')];
  const cocher = (mode) => boutons.forEach((b) => b.setAttribute('aria-checked', String(/** @type {HTMLElement} */ (b).dataset.modeDefaut === mode)));
  cocher(reglages.modeDefaut);
  for (const b of boutons) {
    b.addEventListener('click', () => {
      const mode = /** @type {HTMLElement} */ (b).dataset.modeDefaut;
      cocher(mode);
      chrome.storage.local.set({ modeDefaut: mode });
    });
  }

  const interrupteur = /** @type {HTMLInputElement} */ ($('attenuer'));
  const sous = /** @type {HTMLSelectElement} */ ($('attenuer-sous'));
  interrupteur.checked = reglages.attenuer.actif;
  sous.value = String(reglages.attenuer.sous);
  const enregistrerAttenuer = () => chrome.storage.local.set({ attenuer: { actif: interrupteur.checked, sous: Number(sous.value) } });
  interrupteur.addEventListener('change', enregistrerAttenuer);
  sous.addEventListener('change', enregistrerAttenuer);

  const series = /** @type {HTMLInputElement} */ ($('series'));
  series.checked = reglages.series;
  series.addEventListener('change', () => chrome.storage.local.set({ series: series.checked }));
  const anilist = /** @type {HTMLInputElement} */ ($('anilist'));
  anilist.checked = reglages.anilist;
  anilist.addEventListener('change', () => chrome.storage.local.set({ anilist: anilist.checked }));

  const champs = /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll('[data-seuil]')]);
  for (const c of champs) c.value = ecrireNombre(reglages.seuils[/** @type {'orange' | 'jaune' | 'vert'} */ (c.dataset.seuil)]);
  for (const c of champs) {
    c.addEventListener('change', async () => {
      const saisis = Object.fromEntries(champs.map((x) => [x.dataset.seuil, x.value]));
      const valides = validerSeuils(/** @type {any} */ (saisis));
      for (const x of champs) x.setAttribute('aria-invalid', String(!valides));
      const etat = $('etat-seuils');
      etat.classList.toggle('etat--erreur', !valides);
      if (!valides) {
        etat.textContent = t('seuilsInvalides');
        return;
      }
      await chrome.storage.local.set({ seuils: valides });
      etat.textContent = t('cleEnregistree');
    });
  }
}

/* ---------- Sites en mode pastilles (specs 003 et 004) ---------- */

async function afficherSites() {
  const { sites = {} } = await chrome.storage.local.get('sites');
  const liste = $('sites');
  const entrees = Object.entries(/** @type {Record<string, string>} */ (sites)).sort(([a], [b]) => a.localeCompare(b));
  liste.replaceChildren(
    ...entrees.map(([origine, mode]) => {
      const hote = new URL(origine).hostname.replace(/^www\./, '');
      const dedie = globalThis.__verdict.sites.includes(globalThis.__verdict.cleSite(hote));
      const li = document.createElement('li');
      const nom = document.createElement('span');
      nom.textContent = hote;
      const badge = document.createElement('span');
      badge.className = `ui-badge ${mode === 'liste' ? 'ui-badge--outline' : 'ui-badge--secondary'}`;
      badge.textContent = mode === 'liste' ? t('siteExclu') : t(dedie ? 'adaptateurDedie' : 'detectionGenerique');
      const retirer = document.createElement('button');
      retirer.type = 'button';
      retirer.className = 'ui-btn ui-btn--ghost ui-btn--sm';
      retirer.textContent = t('retirer');
      retirer.setAttribute('aria-label', t('retirerSite', hote));
      retirer.addEventListener('click', async () => {
        const { sites: actuels = {} } = await chrome.storage.local.get('sites');
        delete actuels[origine];
        await chrome.storage.local.set({ sites: actuels });
        if (mode === 'pastilles') await chrome.permissions.remove({ origins: [motifOrigine(origine)] }).catch(() => {});
        await envoyer({ type: 'synchroniser' });
      });
      li.append(nom, badge, retirer);
      return li;
    }),
  );
  $('aucun-site').hidden = entrees.length > 0;
}

async function preparerSites() {
  await afficherSites();
  const formulaire = /** @type {HTMLFormElement} */ ($('ajout-site'));
  const champ = /** @type {HTMLInputElement} */ ($('site-saisi'));
  const etat = $('etat-site');
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const origine = origineDepuisSaisie(champ.value);
    champ.setAttribute('aria-invalid', String(!origine));
    etat.classList.toggle('etat--erreur', !origine);
    if (!origine) {
      etat.textContent = t('siteInvalide');
      return;
    }
    // La demande d'autorisation suit le clic sans rien attendre d'autre.
    // Brave rejette (exception) une demande que le manifeste chargé ne prévoit pas : version périmée.
    const accorde = await chrome.permissions.request({ origins: [motifOrigine(origine)] }).catch(() => null);
    if (!accorde) {
      etat.classList.add('etat--erreur');
      etat.textContent = t(accorde === null ? 'demandeImpossible' : 'autorisationRefuseeSite');
      return;
    }
    const { sites = {} } = await chrome.storage.local.get('sites');
    sites[origine] = 'pastilles';
    await chrome.storage.local.set({ sites });
    await envoyer({ type: 'synchroniser' });
    champ.value = '';
    etat.textContent = t('siteAjoute', new URL(origine).hostname.replace(/^www\./, ''));
  });
  const { tousLesSites } = await lireReglages(chrome.storage.local);
  const interrupteur = /** @type {HTMLInputElement} */ ($('tous-les-sites'));
  interrupteur.checked = tousLesSites && (await chrome.permissions.contains({ origins: [...TOUS_LES_SITES] }));
  interrupteur.addEventListener('change', async () => {
    if (interrupteur.checked) {
      // Autorisation large, demandée explicitement par ce geste.
      const accorde = await chrome.permissions.request({ origins: [...TOUS_LES_SITES] });
      interrupteur.checked = accorde;
      await chrome.storage.local.set({ tousLesSites: accorde });
    } else {
      await chrome.storage.local.set({ tousLesSites: false });
      await chrome.permissions.remove({ origins: [...TOUS_LES_SITES] }).catch(() => {});
    }
    await envoyer({ type: 'synchroniser' });
  });
}

demarrer();
