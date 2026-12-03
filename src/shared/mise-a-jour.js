// Avis de nouvelle version (spec 006) : logique pure, le réseau reste dans le service worker.

export const URL_DERNIERE = 'https://api.github.com/repos/gharel/verdict/releases/latest';
export const PAGE_INSTALLATION = 'https://gharel.github.io/verdict/';
export const INTERVALLE = 24 * 60 * 60 * 1000;

/**
 * Découpe « v1.2.3-rc.1 » en nombres et pré-version.
 * @param {string} version
 */
function decouper(version) {
  const [noyau, pre = ''] = String(version).trim().replace(/^v/i, '').split('-', 2);
  const nombres = noyau.split('.').map((n) => Number.parseInt(n, 10) || 0);
  while (nombres.length < 3) nombres.push(0);
  return { nombres, pre };
}

/**
 * Négatif si a < b, 0 si égales, positif si a > b. Une pré-version passe avant la version finale.
 * @param {string} a @param {string} b
 */
export function comparerVersions(a, b) {
  const x = decouper(a);
  const y = decouper(b);
  for (let i = 0; i < Math.max(x.nombres.length, y.nombres.length); i++) {
    const d = (x.nombres[i] ?? 0) - (y.nombres[i] ?? 0);
    if (d) return d;
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre < y.pre ? -1 : 1;
}

/**
 * Faut-il interroger GitHub maintenant ?
 * @param {{ verifierMaj?: boolean, majVerifieeLe?: number }} etat @param {number} maintenant
 */
export function doitVerifier(etat, maintenant) {
  if (etat.verifierMaj === false) return false;
  const derniere = Number(etat.majVerifieeLe) || 0;
  return derniere > maintenant || maintenant - derniere >= INTERVALLE;
}

/**
 * Version annoncée par la réponse de l'API GitHub, ou null si illisible, brouillon ou pré-version.
 * @param {any} json
 * @returns {{ version: string, url: string } | null}
 */
export function lireRelease(json) {
  if (!json || json.draft || json.prerelease || typeof json.tag_name !== 'string') return null;
  const version = json.tag_name.replace(/^v/i, '');
  if (!/^\d+(\.\d+){0,2}$/.test(version)) return null;
  return { version, url: PAGE_INSTALLATION };
}

/**
 * Nouvelle version à signaler, ou null.
 * @param {{ version: string, url: string } | null | undefined} disponible @param {string} installee
 */
export function nouvelleVersion(disponible, installee) {
  return disponible && comparerVersions(disponible.version, installee) > 0 ? disponible : null;
}
