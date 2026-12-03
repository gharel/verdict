import { describe, expect, it, vi } from 'vitest';
import { clientOmdb, clientTmdb } from '../src/background/sources.js';
import { rechercher } from '../src/background/recherche.js';
import { creerQuota } from '../src/shared/quota.js';
import { stockageFactice } from './stockage-factice.js';

const CLE_OMDB = 'cleomdbsecrete';
const CLE_TMDB = '0123456789abcdef0123456789abcdef';

/** Réponse HTTP factice. */
const rep = (corps, status = 200) => ({ ok: status < 400, status, json: async () => corps });

const PARRAIN_TMDB = { id: 238, title: 'Le Parrain', original_title: 'The Godfather', release_date: '1972-03-14', vote_average: 8.69, vote_count: 21000, poster_path: '/parrain.jpg' };
const PARRAIN_2_TMDB = { id: 240, title: 'Le Parrain, 2e partie', original_title: 'The Godfather Part II', release_date: '1974-12-20', vote_average: 8.57, vote_count: 12000 };
const PARRAIN_OMDB = {
  Response: 'True', Title: 'The Godfather', Year: '1972', imdbID: 'tt0068646', imdbRating: '9.2', imdbVotes: '2,123,456',
  Poster: 'https://m.media-amazon.com/parrain.jpg',
  Ratings: [{ Source: 'Internet Movie Database', Value: '9.2/10' }, { Source: 'Rotten Tomatoes', Value: '97%' }, { Source: 'Metacritic', Value: '100/100' }],
};

/** Imite TMDB et OMDb ; garde les URL et en-têtes reçus. */
function reseauFactice() {
  const appels = [];
  const fetchFn = vi.fn(async (url, init) => {
    const u = new URL(url);
    appels.push({ url: u, init });
    if (u.hostname === 'api.themoviedb.org') {
      if (u.pathname === '/3/search/movie') return rep({ results: u.searchParams.get('query') === 'Le Parrain' ? [PARRAIN_TMDB, PARRAIN_2_TMDB] : [] });
      if (u.pathname === '/3/movie/238') return rep({ ...PARRAIN_TMDB, imdb_id: 'tt0068646' });
      if (u.pathname === '/3/find/tt0068646') return rep({ movie_results: [PARRAIN_TMDB] });
      if (u.pathname === '/3/configuration') return rep({});
      return rep({}, 404);
    }
    const p = u.searchParams;
    if (p.get('i') === 'tt0068646') return rep(PARRAIN_OMDB);
    if (p.get('s') === 'The Godfather') return rep({ Response: 'True', Search: [{ Title: 'The Godfather', Year: '1972', imdbID: 'tt0068646', Type: 'movie' }, { Title: 'The Godfather Part II', Year: '1974', imdbID: 'tt0071562', Type: 'movie' }] });
    return rep({ Response: 'False', Error: 'Movie not found!' });
  });
  return { fetchFn, appels };
}

function preparer({ omdb = true, tmdb = true } = {}) {
  const reseau = reseauFactice();
  const quota = creerQuota({ stockage: stockageFactice() });
  return {
    ...reseau,
    quota,
    clients: {
      omdb: omdb ? clientOmdb(CLE_OMDB, reseau.fetchFn, quota) : null,
      tmdb: tmdb ? clientTmdb(CLE_TMDB, reseau.fetchFn) : null,
    },
  };
}

describe('recherche', () => {
  it('les deux clés : titre français par TMDB, note IMDb par OMDb', async () => {
    const { clients } = preparer();
    const r = await rechercher({ titre: 'Le Parrain', annee: 1972 }, clients);
    expect(r).toMatchObject({
      etat: 'trouve',
      film: { imdbId: 'tt0068646', tmdbId: 238, note: 9.2, source: 'imdb', votes: 2123456, rottenTomatoes: 97, metacritic: 100, lien: 'https://www.imdb.com/title/tt0068646/' },
    });
    expect(r.etat === 'trouve' && r.film.affiche).toBe('https://image.tmdb.org/t/p/w154/parrain.jpg');
  });

  it('TMDB seule : note TMDB signalée comme telle', async () => {
    const { clients } = preparer({ omdb: false });
    const r = await rechercher({ titre: 'Le Parrain', annee: 1972 }, clients);
    expect(r).toMatchObject({ etat: 'trouve', film: { note: 8.69, source: 'tmdb', tmdbId: 238, lien: 'https://www.imdb.com/title/tt0068646/' } });
  });

  it('OMDb seule : recherche par titre original, puis note par identifiant', async () => {
    const { clients } = preparer({ tmdb: false });
    const r = await rechercher({ titre: 'Le Parrain', titreOriginal: 'The Godfather', annee: 1972 }, clients);
    expect(r).toMatchObject({ etat: 'trouve', film: { imdbId: 'tt0068646', note: 9.2, source: 'imdb' } });
  });

  it('OMDb seule, titre français inconnu : introuvable', async () => {
    const { clients } = preparer({ tmdb: false });
    expect(await rechercher({ titre: 'Le Parrain', annee: 1972 }, clients)).toEqual({ etat: 'introuvable' });
  });

  it('identifiant IMDb fourni : une seule requête OMDb', async () => {
    const { clients, appels } = preparer();
    const r = await rechercher({ titre: 'Le Parrain', imdbId: 'tt0068646' }, clients);
    expect(r).toMatchObject({ etat: 'trouve', film: { note: 9.2 } });
    expect(appels).toHaveLength(1);
  });

  it('identifiant IMDb avec TMDB seule : find TMDB', async () => {
    const { clients } = preparer({ omdb: false });
    expect(await rechercher({ titre: 'x', imdbId: 'tt0068646' }, clients)).toMatchObject({ etat: 'trouve', film: { source: 'tmdb', imdbId: 'tt0068646' } });
  });

  it('candidat retenu par identifiant TMDB', async () => {
    const { clients } = preparer();
    expect(await rechercher({ tmdbId: 238 }, clients)).toMatchObject({ etat: 'trouve', film: { note: 9.2, tmdbId: 238 } });
  });
});

describe('clients', () => {
  it('jeton TMDB v4 envoyé en en-tête, jamais dans l’URL', async () => {
    const { fetchFn, appels } = reseauFactice();
    const jeton = 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ4In0.signature';
    await clientTmdb(jeton, fetchFn).tester();
    expect(appels[0].init.headers.authorization).toBe(`Bearer ${jeton}`);
    expect(appels[0].url.searchParams.has('api_key')).toBe(false);
  });

  it('clé TMDB v3 envoyée en paramètre', async () => {
    const { fetchFn, appels } = reseauFactice();
    await clientTmdb(CLE_TMDB, fetchFn).tester();
    expect(appels[0].url.searchParams.get('api_key')).toBe(CLE_TMDB);
  });

  it('clé refusée : motif court, sans la clé', async () => {
    const fetchFn = async () => rep({ Response: 'False', Error: 'Invalid API key!' }, 401);
    const quota = creerQuota({ stockage: stockageFactice() });
    const erreur = await clientOmdb(CLE_OMDB, fetchFn, quota).tester().catch((e) => e);
    expect(erreur.motif).toBe('cle-omdb');
    expect(JSON.stringify(erreur) + erreur.message + erreur.stack).not.toContain(CLE_OMDB);
  });

  it('TMDB 401 → cle-tmdb', async () => {
    await expect(clientTmdb(CLE_TMDB, async () => rep({}, 401)).tester()).rejects.toMatchObject({ motif: 'cle-tmdb' });
  });

  it('panne réseau → reseau', async () => {
    await expect(clientTmdb(CLE_TMDB, async () => { throw new TypeError(`échec https://x/?api_key=${CLE_TMDB}`); }).chercher('x')).rejects.toMatchObject({ motif: 'reseau', message: 'reseau' });
  });

  it('« Request limit reached! » épuise le quota', async () => {
    const quota = creerQuota({ stockage: stockageFactice() });
    const omdb = clientOmdb(CLE_OMDB, async () => rep({ Response: 'False', Error: 'Request limit reached!' }, 401), quota);
    await expect(omdb.parId('tt1')).rejects.toMatchObject({ motif: 'quota' });
    expect(await quota.lire()).toBe(quota.limite);
  });

  it('chaque requête OMDb est comptée', async () => {
    const { clients, quota } = preparer({ tmdb: false });
    await rechercher({ titre: 'The Godfather', annee: 1972 }, clients);
    expect(await quota.lire()).toBe(2);
  });
});
