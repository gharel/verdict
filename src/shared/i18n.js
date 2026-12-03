/**
 * Texte traduit (_locales). Renvoie la clé si le message manque, pour qu'un oubli se voie.
 * @param {string} cle
 * @param {...(string | number)} valeurs
 */
export function t(cle, ...valeurs) {
  return chrome.i18n.getMessage(cle, valeurs.map(String)) || cle;
}

/**
 * Remplit les textes d'une page : data-i18n (contenu), data-i18n-aria-label, data-i18n-placeholder, data-i18n-title.
 * @param {ParentNode} racine
 */
export function traduirePage(racine = document) {
  for (const el of racine.querySelectorAll('[data-i18n]')) el.textContent = t(/** @type {HTMLElement} */ (el).dataset.i18n ?? '');
  for (const attr of ['aria-label', 'placeholder', 'title']) {
    for (const el of racine.querySelectorAll(`[data-i18n-${attr}]`)) {
      el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`) ?? ''));
    }
  }
}
