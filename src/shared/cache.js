import { normaliser } from './titres.js';

const JOUR = 24 * 60 * 60 * 1000;
/** Durée de vie d'un résultat selon son état ; les erreurs ne sont jamais gardées. */
export const DUREES = Object.freeze({ trouve: 7 * JOUR, incertain: JOUR, introuvable: JOUR });
/** Préfixes des entrées du cache : films (0.1), séries, type inconnu et saisons (0.5), animés AniList (1.1). */
const PREFIXES = ['film:', 'serie:', 'tout:', 'saison:', 'anime:'];
/** @param {string} c */
const estDuCache = (c) => PREFIXES.some((p) => c.startsWith(p));
/** @param {string | undefined} type */
const prefixe = (type) => (type === 'serie' ? 'serie:' : type === 'inconnu' ? 'tout:' : 'film:');

/**
 * Clé de cache d'une demande, propre au mode de sources (une note TMDB ne remplace pas une note IMDb).
 * @param {{ titre?: string, annee?: number, imdbId?: string, tmdbId?: number, type?: string }} demande
 * @param {string} mode
 */
export function cleDemande(demande, mode) {
  const p = prefixe(demande.type);
  if (demande.imdbId) return `${p}${mode}:${demande.imdbId}`;
  if (demande.tmdbId) return `${p}${mode}:tmdb${demande.tmdbId}`;
  return `${p}${mode}:${normaliser(demande.titre ?? '')}|${demande.annee ?? ''}`;
}

/**
 * Clé d'un animé cherché sur AniList (sans clé, donc commune à tous les modes de sources).
 * @param {{ titre?: string, annee?: number, saison?: number }} demande
 */
export function cleAnime(demande) {
  return `anime:${normaliser(demande.titre ?? '')}|${demande.annee ?? ''}|${demande.saison ?? ''}`;
}

/**
 * Durée de vie d'un résultat AniList : 1 jour pour un animé en cours de diffusion, comme pour « introuvable ».
 * @param {{ etat: string, film?: { enCours?: boolean } }} resultat
 */
export function dureeAnime(resultat) {
  if (resultat.etat === 'trouve') return resultat.film?.enCours ? DUREES.introuvable : DUREES.trouve;
  return DUREES[/** @type {keyof typeof DUREES} */ (resultat.etat)];
}

/**
 * Clé d'une saison de série.
 * @param {{ imdbId?: string | null, tmdbId?: number | null }} serie
 * @param {number} numero
 * @param {string} mode
 */
export function cleSaison(serie, numero, mode) {
  return `saison:${mode}:${serie.imdbId ?? `tmdb${serie.tmdbId}`}:${numero}`;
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
     * @param {(resultat: any) => number | undefined} [duree] Durée selon le résultat (par défaut selon son état)
     */
    obtenir(cle, calculer, duree = (r) => DUREES[/** @type {keyof typeof DUREES} */ (r.etat)]) {
      const deja = enCours.get(cle);
      if (deja) return deja;
      const promesse = (async () => {
        try {
          const garde = await lire(cle);
          if (garde) return garde;
          const resultat = await calculer();
          const pendant = duree(resultat);
          if (pendant) await ecrire(cle, resultat, pendant);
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
      return Object.keys(tout).filter((c) => estDuCache(c) && !c.startsWith('saison:')).length;
    },
    async vider() {
      const tout = await stockage.get(null);
      const cles = Object.keys(tout).filter(estDuCache);
      if (cles.length) await stockage.remove(cles);
      return cles.length;
    },
  };
}
