// Calculs purs du mode pastilles : scripts à enregistrer, domaines d'un même site (specs 003 et 004).

export const ID_SCRIPT = 'verdict-pastilles';
export const FICHIERS_PASTILLES = Object.freeze(['src/content/detection.js', 'src/content/pastilles.js']);
/** Autorisation demandée pour « Pastilles sur tous les sites ». */
export const TOUS_LES_SITES = Object.freeze(['https://*/*', 'http://*/*']);

/** @param {string} origine « https://www.allocine.fr » */
export const motifOrigine = (origine) => `${origine}/*`;

/**
 * Motifs du script de pastilles selon les sites choisis et les autorisations réellement accordées.
 * @param {{ sites: Record<string, 'pastilles' | 'liste'>, tousLesSites: boolean, accordees: string[] }} etat
 * @returns {{ matches: string[], excludeMatches: string[] }}
 */
export function scriptsPastilles({ sites, tousLesSites, accordees }) {
  const ens = new Set(accordees);
  const entrees = Object.entries(sites ?? {});
  if (tousLesSites) {
    const matches = TOUS_LES_SITES.filter((m) => ens.has(m) || ens.has('<all_urls>'));
    if (matches.length) {
      return { matches, excludeMatches: entrees.filter(([, m]) => m === 'liste').map(([o]) => motifOrigine(o)) };
    }
  }
  const matches = entrees
    .filter(([, m]) => m === 'pastilles')
    .map(([o]) => motifOrigine(o))
    .filter((m) => ens.has(m) || ens.has('<all_urls>'));
  return { matches, excludeMatches: [] };
}

/**
 * Autres domaines du même site déjà en mode pastilles (« exemple.co » quand on visite « exemple.cc »).
 * @param {Record<string, string>} sites
 * @param {string} origine
 * @param {(hote: string) => string} cleSite
 */
export function autresDomaines(sites, origine, cleSite) {
  const cle = cleSite(new URL(origine).hostname);
  return Object.entries(sites ?? {})
    .filter(([o, m]) => m === 'pastilles' && o !== origine && cleSite(new URL(o).hostname) === cle)
    .map(([o]) => o);
}

/**
 * Origine d'un site saisi dans les options : « allocine.fr », « www.allocine.fr/film » ou une adresse complète.
 * Null si la saisie n'est pas un site web.
 * @param {string} saisie
 * @returns {string | null}
 */
export function origineDepuisSaisie(saisie) {
  const brut = String(saisie ?? '').trim();
  if (!brut || /\s/.test(brut)) return null;
  const avecSchema = /^[a-z][a-z0-9+.-]*:\/\//i.test(brut) ? brut : `https://${brut}`;
  try {
    const u = new URL(avecSchema);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    // Un nom de domaine avec au moins un point, ou localhost.
    if (u.hostname !== 'localhost' && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname)) return null;
    return u.origin;
  } catch {
    return null;
  }
}
