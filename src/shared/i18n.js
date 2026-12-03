/** @type {Record<string, { message: string, placeholders?: Record<string, { content: string }> }>} */
let secours = {};

/**
 * Langue de l'extension d'après celle du navigateur : anglais pour un navigateur en anglais,
 * français sinon (langue par défaut du manifeste).
 * @param {string | undefined} ui
 * @returns {'fr' | 'en'}
 */
export function langueDe(ui) {
  return /^en(?:-|$)/i.test(ui ?? '') ? 'en' : 'fr';
}

/** Langue de l'extension dans ce navigateur. */
export function langue() {
  return langueDe(globalThis.chrome?.i18n?.getUILanguage?.());
}

/**
 * Nombre entier écrit selon la langue : « 1 000 » ou « 1,000 ».
 * @param {number} n @param {'fr' | 'en'} [l]
 */
export function ecrireEntier(n, l = langue()) {
  return n.toLocaleString(l === 'en' ? 'en-US' : 'fr-FR');
}

/**
 * Charge le catalogue du paquet. Brave peut garder l'ancien catalogue après « Recharger » :
 * les textes ajoutés depuis manqueraient et la clé s'afficherait à la place.
 */
export async function chargerTextes() {
  try {
    secours = await (await fetch(chrome.runtime.getURL(`_locales/${langue()}/messages.json`))).json();
  } catch {
    secours = {};
  }
}

/**
 * Message du catalogue avec ses paramètres ($NOM$ → $1 → valeur).
 * @param {Record<string, any>} catalogue @param {string} cle @param {string[]} valeurs
 */
export function depuisCatalogue(catalogue, cle, valeurs) {
  const entree = catalogue?.[cle] ?? Object.entries(catalogue ?? {}).find(([k]) => k.toLowerCase() === cle.toLowerCase())?.[1];
  if (!entree?.message) return '';
  const params = Object.fromEntries(Object.entries(entree.placeholders ?? {}).map(([k, v]) => [k.toLowerCase(), v.content]));
  const remplacer = (texte) => texte.replace(/\$(\d)/g, (_, n) => valeurs[Number(n) - 1] ?? '');
  return entree.message.replace(/\$([A-Za-z0-9_@]+)\$/g, (_, nom) => remplacer(params[nom.toLowerCase()] ?? '')).replace(/\$\$/g, '$');
}

/**
 * Texte traduit (_locales). Renvoie la clé si le message manque partout, pour qu'un oubli se voie.
 * @param {string} cle
 * @param {...(string | number)} valeurs
 */
export function t(cle, ...valeurs) {
  const v = valeurs.map(String);
  return chrome.i18n.getMessage(cle, v) || depuisCatalogue(secours, cle, v) || cle;
}

/**
 * Remplit les textes d'une page : data-i18n (contenu), data-i18n-aria-label, data-i18n-placeholder, data-i18n-title.
 * @param {ParentNode} racine
 */
export function traduirePage(racine = document) {
  if (racine === document) document.documentElement.lang = langue();
  for (const el of racine.querySelectorAll('[data-i18n]')) el.textContent = t(/** @type {HTMLElement} */ (el).dataset.i18n ?? '');
  for (const attr of ['aria-label', 'placeholder', 'title']) {
    for (const el of racine.querySelectorAll(`[data-i18n-${attr}]`)) {
      el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`) ?? ''));
    }
  }
}
