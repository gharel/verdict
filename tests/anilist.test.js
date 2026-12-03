import { describe, expect, it, vi } from 'vitest';
import { animeParId, chercherAnime, clientAnilist, filmDepuisAnilist, noteAnilist } from '../src/background/anilist.js';

/** Fiche AniList réduite aux champs demandés (forme des réponses relevées le 3 décembre 2026). */
const fiche = (id, romaji, { english = null, native = null, synonyms = [], annee = 2022, format = 'TV', status = 'FINISHED', moyenne = 74, brute = 75, popularite = 100000, votants = [9000, 3300], suites = [] } = {}) => ({
  id, format, status, seasonYear: annee, startDate: { year: annee },
  title: { romaji, english, native }, synonyms,
  averageScore: moyenne, meanScore: brute, popularity: popularite,
  siteUrl: `https://anilist.co/anime/${id}`, coverImage: { medium: `https://s4.anilist.co/file/${id}.jpg` },
  stats: { scoreDistribution: votants.map((amount) => ({ score: 80, amount })) },
  relations: { edges: suites.map(([rid, f = 'TV']) => ({ relationType: 'SEQUEL', node: { id: rid, type: 'ANIME', format: f } })) },
});

const KEN_1 = fiche(1, 'Tensei Shitara Ken Deshita', { english: 'Reincarnated as a Sword', annee: 2022, suites: [[2]] });
const KEN_2 = fiche(2, 'Tensei Shitara Ken Deshita 2', { english: 'Reincarnated as a Sword Season 2', annee: 2026, status: 'RELEASING', moyenne: 71 });
const TANTEI_1 = fiche(10, 'Tantei wa Mou, Shindeiru.', { english: 'The Detective Is Already Dead', annee: 2021, suites: [[99, 'SPECIAL'], [11]] });
const TANTEI_2 = fiche(11, 'Tantei wa Mou, Shindeiru. Season 2', { annee: 2026, status: 'RELEASING', moyenne: null, brute: 68, votants: [20, 15] });
const RAYEARTH_94 = fiche(20, 'Mahou Kishi Rayearth', { english: 'Magic Knight Rayearth', annee: 1994, popularite: 40000 });
const RAYEARTH_26 = fiche(21, 'Mahou Kishi Rayearth (2026)', { english: 'Magic Knight Rayearth', synonyms: ['Magic Knight Rayearth (2026)'], annee: 2026, popularite: 9000, moyenne: null, brute: 70, votants: [120] });
const RETURNER_1 = fiche(30, 'Kikansha no Mahou wa Tokubetsu desu', { english: "A Returner's Magic Should be Special", annee: 2023, suites: [[31]] });
const RETURNER_2 = fiche(31, 'Kikansha no Mahou wa Tokubetsu desu 2nd Season', { english: "A Returner's Magic Should be Special Season 2", annee: 2026, status: 'RELEASING', moyenne: 69 });

const RECHERCHES = {
  'Tensei Shitara Ken Deshita 2': [KEN_2, KEN_1],
  'Tensei Shitara Ken Deshita': [KEN_1, KEN_2],
  'Tantei wa mou, Shindeiru.': [TANTEI_1],
  'Magic Knight Rayearth': [RAYEARTH_94, RAYEARTH_26],
  "A Returner's Magic Should Be Special": [RETURNER_1, RETURNER_2],
  'Kikansha no Mahou wa Tokubetsu desu 2nd Season': [RETURNER_2],
};
const PAR_ID = Object.fromEntries([KEN_1, KEN_2, TANTEI_1, TANTEI_2, RAYEARTH_94, RAYEARTH_26, RETURNER_1, RETURNER_2].map((m) => [m.id, m]));

/** Imite l'API GraphQL d'AniList, lots compris ; garde les requêtes reçues. */
function anilistFactice({ statuts = [] } = {}) {
  const requetes = [];
  const fetchFn = vi.fn(async (url, init) => {
    const corps = JSON.parse(init.body);
    requetes.push({ url, init, corps });
    const status = statuts.shift() ?? 200;
    if (status !== 200) return { ok: false, status, headers: { get: () => '1' }, json: async () => ({ errors: [{ status }] }) };
    const data = {};
    for (const [nom, valeur] of Object.entries(corps.variables)) {
      const alias = nom.replace('v', 'q');
      data[alias] = typeof valeur === 'number' ? PAR_ID[valeur] ?? null : { media: RECHERCHES[valeur] ?? [] };
    }
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data }) };
  });
  return { fetchFn, requetes };
}

const client = (f, options = {}) => clientAnilist(f.fetchFn, { delai: 0, attendre: async () => {}, ...options });

describe('AniList : note', () => {
  it('averageScore sur 100 devient une note sur 10', () => {
    expect(noteAnilist({ averageScore: 74 })).toBe(7.4);
  });
  it('sans averageScore : moyenne brute à partir de 50 votants, sinon pas de note', () => {
    expect(noteAnilist(RAYEARTH_26)).toBe(7);
    expect(noteAnilist(TANTEI_2)).toBeNull();
  });
  it('fiche au format de Verdict', () => {
    expect(filmDepuisAnilist(KEN_2, 2)).toMatchObject({ source: 'anilist', note: 7.1, votes: 12300, lien: 'https://anilist.co/anime/2', type: 'serie', enCours: true, saisonAnime: 2, imdbId: null });
    expect(filmDepuisAnilist({ ...KEN_1, siteUrl: 'javascript:alert(1)', coverImage: { medium: 'http://x' } })).toMatchObject({ lien: 'https://anilist.co/anime/1', affiche: null });
  });
});

describe('AniList : correspondance', () => {
  it('saison 2 par le titre de la fiche de suite, recherches groupées dans une seule requête', async () => {
    const f = anilistFactice();
    const r = await chercherAnime({ titre: 'Tensei Shitara Ken Deshita', autresTitres: ['Tensei Shitara Ken Deshita 2'], saison: 2 }, client(f));
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 2, note: 7.1, saisonAnime: 2 } });
    expect(f.requetes).toHaveLength(1);
    expect(f.requetes[0].url).toBe('https://graphql.anilist.co');
    expect(f.requetes[0].init.method).toBe('POST');
  });

  it('saison 1 : la fiche de la saison 2 est écartée', async () => {
    const r = await chercherAnime({ titre: 'Tensei Shitara Ken Deshita' }, client(anilistFactice()));
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 1, note: 7.4 } });
    expect(r.film.saisonAnime).toBeUndefined();
  });

  it('saison 2 introuvable par la recherche : relation SEQUEL depuis la saison 1 (un spécial est sauté)', async () => {
    const f = anilistFactice();
    const r = await chercherAnime({ titre: 'Tantei wa mou, Shindeiru.', saison: 2 }, client(f));
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 11, note: null, saisonAnime: 2 } });
    expect(f.requetes.at(-1).corps.variables).toEqual({ v0: 11 });
  });

  it('titre anglais contre titre romaji, saison lue dans les titres de la fiche', async () => {
    const r = await chercherAnime(
      { titre: 'A Returner’s Magic Should Be Special', saison: 2, annee: 2026, autresTitres: ['Kikansha no Mahou wa Tokubetsu desu 2nd Season', "A Returner's Magic Should be Special Season 2"] },
      client(anilistFactice()),
    );
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 31, note: 6.9 } });
  });

  it('homonymes départagés par l’année', async () => {
    const r = await chercherAnime({ titre: 'Magic Knight Rayearth', annee: 2026 }, client(anilistFactice()));
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 21, note: 7 } });
  });

  it('homonymes sans année ni popularité écrasante : à confirmer', async () => {
    const r = await chercherAnime({ titre: 'Magic Knight Rayearth' }, client(anilistFactice()));
    expect(r.etat).toBe('incertain');
    expect(r.candidats.map((c) => c.id)).toEqual([20, 21]);
    expect(r.candidats[0]).toMatchObject({ source: 'anilist', annee: 1994 });
  });

  it('titre inconnu : introuvable (repli sur IMDb et TMDB par le service worker)', async () => {
    expect(await chercherAnime({ titre: 'Paw and Palaces' }, client(anilistFactice()))).toEqual({ etat: 'introuvable' });
  });

  it('choix de l’utilisateur par identifiant', async () => {
    expect(await animeParId(20, undefined, client(anilistFactice()))).toMatchObject({ etat: 'trouve', film: { anilistId: 20 } });
  });
});

describe('AniList : client', () => {
  it('limite par minute : la requête de trop attend son tour au lieu d’échouer', async () => {
    const f = anilistFactice();
    let t = 0;
    const attentes = [];
    const c = clientAnilist(f.fetchFn, { delai: 0, limite: 2, lot: 1, maintenant: () => t, attendre: async (ms) => { attentes.push(ms); t += ms; } });
    await Promise.all([c.parId(1), c.parId(2), c.parId(10)]);
    expect(f.requetes).toHaveLength(3);
    expect(attentes).toHaveLength(1);
    expect(attentes[0]).toBeGreaterThanOrEqual(60_000);
  });

  it('429 : nouvel essai après Retry-After', async () => {
    const f = anilistFactice({ statuts: [429] });
    const attentes = [];
    const c = clientAnilist(f.fetchFn, { delai: 0, attendre: async (ms) => { attentes.push(ms); } });
    expect(await c.parId(1)).toMatchObject({ id: 1 });
    expect(attentes).toEqual([1000]);
  });

  it('429 répété : erreur « quota-anilist », sans URL ni détail', async () => {
    const f = anilistFactice({ statuts: [429, 429, 429] });
    await expect(client(f).parId(1)).rejects.toMatchObject({ motif: 'quota-anilist' });
  });

  it('seul le titre part vers AniList', async () => {
    const f = anilistFactice();
    await client(f).chercher('Tensei Shitara Ken Deshita');
    const { variables } = f.requetes[0].corps;
    expect(variables).toEqual({ v0: 'Tensei Shitara Ken Deshita' });
    expect(f.requetes[0].init.credentials).toBe('omit');
  });
});

describe('AniList : saison 2 sous un autre nom (spec 007)', () => {
  it('« … S2 » : la fiche de la saison 1 au même nom n’est pas retenue, la suite l’est par SEQUEL', async () => {
    const S1 = fiche(50, 'Shin Tennis no Oujisama: U-17 World Cup', { annee: 2022, suites: [[51]] });
    const S2 = fiche(51, 'Shin Tennis no Oujisama: U-17 World Cup Semifinal', { annee: 2026, moyenne: 64 });
    const fetchFn = vi.fn(async (_url, init) => {
      const { variables } = JSON.parse(init.body);
      const data = Object.fromEntries(Object.entries(variables).map(([k, v]) => [k.replace('v', 'q'), typeof v === 'number' ? { 50: S1, 51: S2 }[v] : { media: [S1, S2] }]));
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data }) };
    });
    const r = await chercherAnime({ titre: 'Shin Tennis no Ouji-sama: U-17 WORLD CUP', saison: 2, autresTitres: ['Shin Tennis no Ouji-sama: U-17 WORLD CUP S2'] }, clientAnilist(fetchFn, { delai: 0 }));
    expect(r).toMatchObject({ etat: 'trouve', film: { anilistId: 51, note: 6.4, saisonAnime: 2 } });
  });
});
