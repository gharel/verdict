import { normaliser } from './titres.js';

const JOUR = 24 * 60 * 60 * 1000;
/** Durée de vie d'un résultat selon son état ; les erreurs ne sont jamais gardées. */
export const DUREES = Object.freeze({ trouve: 7 * JOUR, incertain: JOUR, introuvable: JOUR });
const PREFIXE = 'film:';

/**
 * Clé de cache d'une demande, propre au mode de sources (une note TMDB ne remplace pas une note IMDb).
 * @param {{ titre?: string, annee?: number, imdbId?: string, tmdbId?: number }} demande
 * @param {string} mode
 */
export function cleDemande(demande, mode) {
  if (demande.imdbId) return `${PREFIXE}${mode}:${demande.imdbId}`;
  if (demande.tmdbId) return `${PREFIXE}${mode}:tmdb${demande.tmdbId}`;
  return `${PREFIXE}${mode}:${normaliser(demande.titre ?? '')}|${demande.annee ?? ''}`;
}

/**
 * @typedef {{
 *   get(cle: string | null): Promise<Record<string, any>>,
 *   set(valeurs: Record<string, any>): Promise<void>,
 *   remove(cles: string | string[]): Promise<void>,
 * }} Stockage
 */

/**
 * Cache des résultats, dans chrome.storage.local en production. Deux demandes identiques
 * simultanées ne font qu'un seul calcul.
 * @param {{ stockage: Stockage, maintenant?: () => number }} options
 */
export function creerCache({ stockage, maintenant = Date.now }) {
  /** @type {Map<string, Promise<any>>} */
  const enCours = new Map();

  /** @param {string} cle */
  async function lire(cle) {
    const entree = (await stockage.get(cle))[cle];
    if (!entree) return null;
    if (entree.expire <= maintenant()) {
      await stockage.remove(cle);
      return null;
    }
    return entree.valeur;
  }

  /**
   * @param {string} cle
   * @param {any} valeur
   * @param {number} duree
   */
  async function ecrire(cle, valeur, duree) {
    await stockage.set({ [cle]: { valeur, expire: maintenant() + duree } });
  }

  return {
    lire,
    ecrire,
    /**
     * Résultat gardé, ou calculé puis gardé selon son état.
     * @param {string} cle
     * @param {() => Promise<{ etat: string }>} calculer
     */
    obtenir(cle, calculer) {
      const deja = enCours.get(cle);
      if (deja) return deja;
      const promesse = (async () => {
        try {
          const garde = await lire(cle);
          if (garde) return garde;
          const resultat = await calculer();
          const duree = DUREES[/** @type {keyof typeof DUREES} */ (resultat.etat)];
          if (duree) await ecrire(cle, resultat, duree);
          return resultat;
        } finally {
          enCours.delete(cle);
        }
      })();
      enCours.set(cle, promesse);
      return promesse;
    },
    async compter() {
      const tout = await stockage.get(null);
      return Object.keys(tout).filter((c) => c.startsWith(PREFIXE)).length;
    },
    async vider() {
      const tout = await stockage.get(null);
      const cles = Object.keys(tout).filter((c) => c.startsWith(PREFIXE));
      if (cles.length) await stockage.remove(cles);
      return cles.length;
    },
  };
}
