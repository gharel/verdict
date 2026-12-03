/** Imitation de chrome.storage.local pour les tests. */
export function stockageFactice() {
  const donnees = new Map();
  return {
    donnees,
    /** @param {string | string[] | null} cles */
    async get(cles) {
      if (cles === null) return Object.fromEntries(donnees);
      const r = {};
      for (const c of [].concat(cles)) if (donnees.has(c)) r[c] = structuredClone(donnees.get(c));
      return r;
    },
    /** @param {Record<string, any>} valeurs */
    async set(valeurs) {
      for (const [c, v] of Object.entries(valeurs)) donnees.set(c, structuredClone(v));
    },
    /** @param {string | string[]} cles */
    async remove(cles) {
      for (const c of [].concat(cles)) donnees.delete(c);
    },
  };
}
