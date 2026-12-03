/** Imitation de chrome.storage.local pour les tests. */
export function stockageFactice() {
  const donnees = new Map();
  return {
    donnees,
    /** @param {string | null} cle */
    async get(cle) {
      if (cle === null) return Object.fromEntries(donnees);
      return donnees.has(cle) ? { [cle]: structuredClone(donnees.get(cle)) } : {};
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
