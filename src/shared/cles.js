/**
 * Type d'une clé TMDB : clé d'API v3 (32 caractères hexadécimaux) ou jeton d'accès en lecture v4 (JWT).
 * @param {string | undefined | null} cle
 * @returns {'v3' | 'v4' | null}
 */
export function typeCleTmdb(cle) {
  const c = String(cle ?? '').trim();
  if (/^[0-9a-f]{32}$/i.test(c)) return 'v3';
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(c)) return 'v4';
  return null;
}

/**
 * Sources utilisables selon les clés saisies.
 * @param {{ omdb?: string, tmdb?: string } | undefined} cles
 * @returns {'les-deux' | 'omdb' | 'tmdb' | null}
 */
export function modeSources(cles) {
  const omdb = Boolean(cles?.omdb?.trim());
  const tmdb = Boolean(cles?.tmdb?.trim());
  if (omdb && tmdb) return 'les-deux';
  if (omdb) return 'omdb';
  if (tmdb) return 'tmdb';
  return null;
}
