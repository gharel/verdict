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
    /**
     * Résultats marqués de leur type (media_type « movie » ou « tv »).
     * @param {string} titre
     * @param {'film' | 'serie' | 'inconnu'} [type]
     */
    async chercher(titre, type = 'film') {
      const chemin = type === 'serie' ? '/search/tv' : type === 'inconnu' ? '/search/multi' : '/search/movie';
      const r = await lire(chemin, { query: titre, language: 'fr-FR', include_adult: 'false' });
      const media = type === 'serie' ? 'tv' : 'movie';
      return (r?.results ?? [])
        .map((/** @type {any} */ m) => ({ ...m, media_type: m.media_type ?? media }))
        .filter((/** @type {any} */ m) => m.media_type === 'movie' || m.media_type === 'tv');
    },
    /**
     * @param {number} id
     * @param {'film' | 'serie'} [type]
     */
    async details(id, type = 'film') {
      if (type === 'serie') {
        const d = await lire(`/tv/${id}`, { language: 'fr-FR', append_to_response: 'external_ids' });
        return d && { ...d, media_type: 'tv', imdb_id: d.external_ids?.imdb_id ?? null };
      }
      const d = await lire(`/movie/${id}`, { language: 'fr-FR' });
      return d && { ...d, media_type: 'movie' };
    },
    /** @param {string} imdbId */
    async trouverImdb(imdbId) {
      const r = await lire(`/find/${imdbId}`, { external_source: 'imdb_id', language: 'fr-FR' });
      const film = r?.movie_results?.[0];
      if (film) return { ...film, media_type: 'movie' };
      const serie = r?.tv_results?.[0];
      return serie ? { ...serie, media_type: 'tv' } : null;
    },
    /** @param {number} id @param {number} numero */
    saison: (id, numero) => lire(`/tv/${id}/season/${numero}`, { language: 'fr-FR' }),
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
     * @param {'film' | 'serie' | 'inconnu'} [type]
     */
    async chercher(titre, annee, type = 'film') {
      const t = type === 'serie' ? 'series' : type === 'film' ? 'movie' : undefined;
      const r = await lire({ s: titre, type: t });
      const utiles = (r?.Search ?? []).filter((/** @type {any} */ m) => m.Type === 'movie' || m.Type === 'series');
      if (utiles.length) return utiles;
      // Année d'une saison : sans intérêt pour retrouver la série par « t= ».
      if (!annee || type === 'serie') return [];
      const seul = await lire({ t: titre, y: annee, type: t });
      return seul && (seul.Type === 'movie' || seul.Type === 'series') ? [seul] : [];
    },
    /** @param {string} imdbId */
    parId: (imdbId) => lire({ i: imdbId }),
    /** Épisodes d'une saison avec leur note IMDb. @param {string} imdbId @param {number} numero */
    saison: (imdbId, numero) => lire({ i: imdbId, Season: numero }),
  };
}
