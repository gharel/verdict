import { ErreurVerdict } from './erreurs.js';

/** Quota gratuit d'OMDb, par jour. */
export const LIMITE_OMDB = 1000;
const CLE = 'quota:omdb';

/**
 * Compteur des requêtes OMDb du jour (UTC). Refuse toute requête au-delà de la limite.
 * @param {{ stockage: import('./cache.js').Stockage, maintenant?: () => number, limite?: number }} options
 */
export function creerQuota({ stockage, maintenant = Date.now, limite = LIMITE_OMDB }) {
  const jour = () => new Date(maintenant()).toISOString().slice(0, 10);
  let file = Promise.resolve();

  async function lire() {
    const v = (await stockage.get(CLE))[CLE];
    return v && v.jour === jour() ? v.n : 0;
  }

  return {
    limite,
    lire,
    /** Compte une requête ; lève ErreurVerdict('quota') si la limite est atteinte. */
    consommer() {
      const p = file.then(async () => {
        const n = await lire();
        if (n >= limite) throw new ErreurVerdict('quota');
        await stockage.set({ [CLE]: { jour: jour(), n: n + 1 } });
      });
      file = p.catch(() => {});
      return p;
    },
    /** OMDb a répondu « limite atteinte » : plus aucune requête aujourd'hui. */
    async epuiser() {
      await stockage.set({ [CLE]: { jour: jour(), n: limite } });
    },
  };
}
