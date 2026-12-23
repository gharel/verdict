// @vitest-environment jsdom
// Séries (spec 005) : indices dans les titres, type, recherche, notes par saison, cache, réglage.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import '../src/content/detection.js';
import { clientOmdb, clientTmdb } from '../src/background/sources.js';
import { filmDepuisOmdb, noteSaison, rechercher } from '../src/background/recherche.js';
import { cleDemande, cleSaison } from '../src/shared/cache.js';
import { choisir } from '../src/shared/titres.js';
import { lireReglages } from '../src/shared/reglages.js';
import { creerQuota } from '../src/shared/quota.js';
import { stockageFactice } from './stockage-factice.js';

const v = globalThis.__verdict;
const charger = (nom, url = 'https://example.org/') =>
  new JSDOM(readFileSync(join(process.cwd(), 'tests', 'pages', nom), 'utf8'), { url }).window.document;

describe('indices de série dans un titre', () => {
  it.each([
    ['Dexter : Resurrection – Saison 2', 'Dexter : Resurrection', 2],
    ['Tulsa King - Saison 4', 'Tulsa King', 4],
    ['12 12 12 - Saison 1', '12 12 12', 1],
    ['The Bear Season 3', 'The Bear', 3],
    ['Severance S02', 'Severance', 2],
    ['Severance S02E05', 'Severance', 2],
    ['Fargo (saison 2)', 'Fargo', 2],
    ['Chernobyl (mini-série)', 'Chernobyl', undefined],
    ['The Office (TV Series)', 'The Office', undefined],
  ])('%s', (brut, titre, saison) => {
    expect(v.indicesSerie(brut)).toEqual({ titre, saison, serie: true });
  });

  it.each(['1917', 'Inception', 'Saison 2', 'S.W.A.T.', 'Les Saisons'])('%s : pas une série', (brut) => {
    expect(v.indicesSerie(brut)).toEqual({ titre: brut, saison: undefined, serie: false });
  });
});

describe('type détecté', () => {
  it('rubrique séries au modèle DLE : séries par l’adresse, saisons séparées', () => {
    const films = v.detecter(charger('dle-series.html', 'https://cineexemple.example/serie-en-streaming/'));
    expect(films.map((f) => [f.titre, f.saison, f.type])).toEqual([
      ['Dexter : Resurrection', 2, 'serie'],
      ['Tulsa King', 4, 'serie'],
      ['12 12 12', 1, 'serie'],
      ['Inception', undefined, 'film'],
      ['Tulsa King', 3, 'serie'],
    ]);
  });

  it('JSON-LD TVSeason et TVSeries', () => {
    const films = v.detecter(charger('jsonld-serie.html'));
    expect(films.map((f) => [f.titre, f.annee, f.saison, f.type, f.imdbId])).toEqual([
      ['Fargo', 2014, 2, 'serie', 'tt2802850'],
      ['The Office', 2005, undefined, 'serie', undefined],
    ]);
  });

  it('JSON-LD Movie : film ; « Titre (année) » sans indice : inconnu', () => {
    expect(v.detecter(charger('jsonld-simple.html'))[0].type).toBe('film');
    expect(v.detecter(charger('article.html'))[0].type).toBe('inconnu');
  });
});

describe('correspondance', () => {
  it('série : l’année vue peut être celle d’une saison récente', () => {
    const candidats = [{ id: 1, titre: 'Tulsa King', annee: 2022, type: /** @type {const} */ ('serie'), votes: 900 }];
    expect(choisir({ titre: 'Tulsa King', annee: 2025 }, candidats).etat).toBe('trouve');
    expect(choisir({ titre: 'Tulsa King', annee: 2018 }, candidats).etat).toBe('introuvable');
  });

  it('film et série du même nom, popularité proche : à confirmer', () => {
    const r = choisir({ titre: 'Fargo' }, [
      { id: 1, titre: 'Fargo', annee: 1996, type: 'film', votes: 7000 },
      { id: 2, titre: 'Fargo', annee: 2014, type: 'serie', votes: 2500 },
    ]);
    expect(r.etat).toBe('incertain');
  });
});

/* ---------- Recherche avec réseau simulé ---------- */

const rep = (corps, status = 200) => ({ ok: status < 400, status, json: async () => corps });
const FARGO_TV = { id: 60622, name: 'Fargo', original_name: 'Fargo', first_air_date: '2014-04-15', vote_average: 8.3, vote_count: 2500, poster_path: '/fargo.jpg' };
const FARGO_FILM = { id: 275, title: 'Fargo', original_title: 'Fargo', release_date: '1996-03-08', vote_average: 7.8, vote_count: 7000 };
const TULSA_TV = { id: 153312, name: 'Tulsa King', original_name: 'Tulsa King', first_air_date: '2022-11-13', vote_average: 8.2, vote_count: 900 };

function reseau() {
  const appels = [];
  const fetchFn = vi.fn(async (url) => {
    const u = new URL(url);
    appels.push(u);
    const q = u.searchParams.get('query');
    if (u.hostname === 'api.themoviedb.org') {
      if (u.pathname === '/3/search/tv') return rep({ results: q === 'Tulsa King' ? [TULSA_TV] : q === 'Fargo' ? [FARGO_TV] : [] });
      if (u.pathname === '/3/search/multi') return rep({ results: q === 'Fargo' ? [{ ...FARGO_FILM, media_type: 'movie' }, { ...FARGO_TV, media_type: 'tv' }, { id: 9, name: 'Fargo', media_type: 'person' }] : [] });
      if (u.pathname === '/3/tv/153312') return rep({ ...TULSA_TV, status: 'Returning Series', number_of_seasons: 3, external_ids: { imdb_id: 'tt9581768' } });
      if (u.pathname === '/3/tv/153312/season/2') return rep({ vote_average: 0, episodes: [{ vote_average: 8, vote_count: 10, air_date: '2024-09-15' }, { vote_average: 7, vote_count: 5, air_date: '2024-09-22' }] });
      return rep({}, 404);
    }
    const p = u.searchParams;
    if (p.get('i') === 'tt9581768' && p.get('Season') === '2') {
      return rep({ Response: 'True', Episodes: [{ imdbRating: '8.1', Released: '2024-09-15' }, { imdbRating: '7.6', Released: '2024-09-22' }, { imdbRating: 'N/A', Released: '2024-09-29' }] });
    }
    if (p.get('i') === 'tt9581768') return rep({ Response: 'True', Type: 'series', Title: 'Tulsa King', Year: '2022–', imdbID: 'tt9581768', imdbRating: '8.0', imdbVotes: '120,000', totalSeasons: '3' });
    if (p.get('s') === 'Tulsa King' && p.get('type') === 'series') return rep({ Response: 'True', Search: [{ Title: 'Tulsa King', Year: '2022–', imdbID: 'tt9581768', Type: 'series' }] });
    return rep({ Response: 'False', Error: 'Movie not found!' });
  });
  return { fetchFn, appels };
}

function clients({ omdb = true, tmdb = true } = {}) {
  const r = reseau();
  const quota = creerQuota({ stockage: stockageFactice() });
  return { ...r, clients: { omdb: omdb ? clientOmdb('cle', r.fetchFn, quota) : null, tmdb: tmdb ? clientTmdb('0123456789abcdef0123456789abcdef', r.fetchFn) : null } };
}

describe('recherche des séries', () => {
  it('les deux clés : série TMDB, identifiant IMDb par external_ids, note IMDb de la série', async () => {
    const { clients: c, appels } = clients();
    const r = await rechercher({ titre: 'Tulsa King', annee: 2025, type: 'serie' }, c);
    expect(r).toMatchObject({ etat: 'trouve', film: { type: 'serie', titre: 'Tulsa King', annee: 2022, imdbId: 'tt9581768', note: 8, source: 'imdb', saisons: 3, enCours: true, anneeFin: null } });
    expect(appels.map((u) => u.pathname)).toContain('/3/search/tv');
  });

  it('OMDb seule : type=series', async () => {
    const { clients: c } = clients({ tmdb: false });
    const r = await rechercher({ titre: 'Tulsa King', type: 'serie' }, c);
    expect(r).toMatchObject({ etat: 'trouve', film: { type: 'serie', note: 8, saisons: 3, enCours: true } });
  });

  it('type inconnu : films et séries ensemble, le type dans chaque choix', async () => {
    const { clients: c } = clients({ omdb: false });
    const r = await rechercher({ titre: 'Fargo', type: 'inconnu' }, c);
    expect(r.etat).toBe('incertain');
    expect(r.etat === 'incertain' && r.candidats.map((x) => [x.annee, x.type])).toEqual([[1996, 'film'], [2014, 'serie']]);
  });

  it('série OMDb terminée : période', () => {
    expect(filmDepuisOmdb({ Type: 'series', Title: 'The Office', Year: '2005–2013', imdbID: 'tt0386676', imdbRating: '9.0', totalSeasons: '9' })).toMatchObject({ type: 'serie', annee: 2005, anneeFin: 2013, enCours: false, saisons: 9 });
  });
});

describe('notes par saison', () => {
  const jour = new Date('2026-12-03T12:00:00Z');
  it('OMDb : moyenne IMDb des épisodes notés', async () => {
    const { clients: c } = clients();
    expect(await noteSaison({ imdbId: 'tt9581768', tmdbId: 153312 }, 2, c, jour)).toEqual({ saison: 2, note: 7.9, source: 'imdb', episodes: 2, enCours: true });
  });
  it('TMDB seule : moyenne des épisodes si la saison n’a pas de note', async () => {
    const { clients: c } = clients({ omdb: false });
    expect(await noteSaison({ imdbId: 'tt9581768', tmdbId: 153312 }, 2, c, jour)).toEqual({ saison: 2, note: 7.5, source: 'tmdb', episodes: 2, enCours: false });
  });
  it('saison inconnue : null', async () => {
    const { clients: c } = clients({ omdb: false });
    expect(await noteSaison({ tmdbId: 153312 }, 9, c, jour)).toBeNull();
  });
});

describe('cache et réglage', () => {
  it('clés distinctes par type ; celles des films inchangées depuis la 0.4', () => {
    expect(cleDemande({ titre: 'Fargo', annee: 1996 }, 'les-deux')).toBe('film:les-deux:fargo|1996');
    expect(cleDemande({ titre: 'Fargo', type: 'film' }, 'omdb')).toBe('film:omdb:fargo|');
    expect(cleDemande({ titre: 'Fargo', type: 'serie' }, 'omdb')).toBe('serie:omdb:fargo|');
    expect(cleDemande({ titre: 'Fargo', type: 'inconnu' }, 'omdb')).toBe('tout:omdb:fargo|');
    expect(cleSaison({ imdbId: 'tt2802850' }, 2, 'omdb')).toBe('saison:omdb:tt2802850:2');
    expect(cleSaison({ tmdbId: 60622 }, 1, 'tmdb')).toBe('saison:tmdb:tmdb60622:1');
  });
  it('séries incluses par défaut, désactivables', async () => {
    const s = stockageFactice();
    expect((await lireReglages(s)).series).toBe(true);
    await s.set({ series: false });
    expect((await lireReglages(s)).series).toBe(false);
  });
});
