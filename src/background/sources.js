// Clients TMDB et OMDb. Ils ne renvoient jamais la clé ni l'URL dans une erreur.
import { ErreurVerdict } from '../shared/erreurs.js';
import { typeCleTmdb } from '../shared/cles.js';

const TMDB = 'https://api.themoviedb.org/3';
const OMDB = 'https://www.omdbapi.com/';
export const IMAGES_TMDB = 'https://image.tmdb.org/t/p/w154';

/**
 * @param {typeof fetch} fetchFn
 * @param {URL} url
 * @param {RequestInit} [init]
 */
async function appeler(fetchFn, url, init) {
  try {
    return await fetchFn(url, init);
  } catch {
    throw new ErreurVerdict('reseau');
  }
}

/**
 * @param {string} cle Clé v3 ou jeton v4
 * @param {typeof fetch} fetchFn
 */
export function clientTmdb(cle, fetchFn) {
  const propre = cle.trim();
  const type = typeCleTmdb(propre);

  /**
   * @param {string} chemin
   * @param {Record<string, string | number | undefined>} [params]
   */
  async function lire(chemin, params = {}) {
    const url = new URL(TMDB + chemin);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    /** @type {Record<string, string>} */
    const entetes = { accept: 'application/json' };
    if (type === 'v4') entetes.authorization = `Bearer ${propre}`;
    else url.searchParams.set('api_key', propre);
    const rep = await appeler(fetchFn, url, { headers: entetes });
    if (rep.status === 401) throw new ErreurVerdict('cle-tmdb');
    if (rep.status === 429) throw new ErreurVerdict('quota-tmdb');
    if (rep.status === 404) return null;
    if (!rep.ok) throw new ErreurVerdict('reseau');
    try {
      return await rep.json();
    } catch {
      throw new ErreurVerdict('reseau');
    }
  }

  return {
    async tester() {
      if (!type) throw new ErreurVerdict('cle-tmdb');
      await lire('/configuration');
    },
    /** @param {string} titre */
    async chercher(titre) {
      const r = await lire('/search/movie', { query: titre, language: 'fr-FR', include_adult: 'false' });
      return r?.results ?? [];
    },
    /** @param {number} id */
    details: (id) => lire(`/movie/${id}`, { language: 'fr-FR' }),
    /** @param {string} imdbId */
    async trouverImdb(imdbId) {
      const r = await lire(`/find/${imdbId}`, { external_source: 'imdb_id', language: 'fr-FR' });
      return r?.movie_results?.[0] ?? null;
    },
  };
}

/**
 * @param {string} cle
 * @param {typeof fetch} fetchFn
 * @param {ReturnType<typeof import('../shared/quota.js').creerQuota>} quota
 */
export function clientOmdb(cle, fetchFn, quota) {
  const propre = cle.trim();

  /** @param {Record<string, string | number | undefined>} params */
  async function lire(params) {
    await quota.consommer();
    const url = new URL(OMDB);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    url.searchParams.set('apikey', propre);
    const rep = await appeler(fetchFn, url);
    let donnees;
    try {
      donnees = await rep.json();
    } catch {
      throw new ErreurVerdict(rep.status === 401 ? 'cle-omdb' : 'reseau');
    }
    if (donnees?.Response === 'False') {
      const message = String(donnees.Error ?? '');
      if (/limit/i.test(message)) {
        await quota.epuiser();
        throw new ErreurVerdict('quota');
      }
      if (/api ?key/i.test(message) || rep.status === 401) throw new ErreurVerdict('cle-omdb');
      return null; // « Movie not found! », « Too many results. »
    }
    if (!rep.ok) throw new ErreurVerdict('reseau');
    return donnees;
  }

  return {
    async tester() {
      const d = await lire({ i: 'tt0111161' });
      if (!d) throw new ErreurVerdict('cle-omdb');
    },
    /**
     * @param {string} titre
     * @param {number} [annee]
     */
    async chercher(titre, annee) {
      const r = await lire({ s: titre, type: 'movie' });
      if (r?.Search?.length) return r.Search;
      if (!annee) return [];
      const seul = await lire({ t: titre, y: annee, type: 'movie' });
      return seul ? [seul] : [];
    },
    /** @param {string} imdbId */
    parId: (imdbId) => lire({ i: imdbId }),
  };
}
