// Recherche d'un film ou d'une série et de sa note selon les clés disponibles (ADR 0002, spec 005).
import { choisir } from '../shared/titres.js';
import { IMAGES_TMDB } from './sources.js';

/**
 * @typedef {'film' | 'serie'} Type
 * @typedef {{
 *   titre: string, annee: number | null, imdbId: string | null, tmdbId: number | null,
 *   note: number | null, source: 'imdb' | 'tmdb', votes: number | null,
 *   rottenTomatoes: number | null, metacritic: number | null, affiche: string | null, lien: string,
 *   type: Type, anneeFin?: number | null, enCours?: boolean, saisons?: number | null, animeJaponais?: boolean, titreOriginal?: string,
 * }} Film
 * @typedef {{
 *   titre?: string, titreOriginal?: string, autresTitres?: string[], annee?: number, imdbId?: string, tmdbId?: number,
 *   type?: Type | 'inconnu', saison?: number,
 * }} Demande
 * @typedef {{ source: 'tmdb' | 'omdb', id: string | number, titre: string, titreOriginal?: string, annee?: number, votes?: number, affiche?: string | null, type: Type }} Candidat
 * @typedef {{ etat: 'trouve', film: Film } | { etat: 'incertain', candidats: Candidat[] } | { etat: 'introuvable' }} Resultat
 * @typedef {{ saison: number, note: number | null, source: 'imdb' | 'tmdb', episodes: number, enCours: boolean }} NoteSaison
 * @typedef {{ tmdb: ReturnType<typeof import('./sources.js').clientTmdb> | null, omdb: ReturnType<typeof import('./sources.js').clientOmdb> | null }} Clients
 */

/** @param {unknown} v */
const entier = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
/** @param {string | undefined} date */
const anneeDe = (date) => entier(String(date ?? '').slice(0, 4));
/** @param {number[]} notes */
const moyenne = (notes) => (notes.length ? Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 10) / 10 : null);

/**
 * @param {any} d Réponse OMDb par identifiant
 * @returns {Film}
 */
export function filmDepuisOmdb(d) {
  const note = parseFloat(d.imdbRating);
  /** @param {string} nom */
  const avis = (nom) => d.Ratings?.find((/** @type {any} */ r) => r.Source === nom)?.Value;
  const serie = d.Type === 'series';
  const animeJaponais = /animation/i.test(d.Genre ?? '') && /japan/i.test(d.Country ?? '');
  // « 2008–2013 », « 2019– » (en cours) ou « 2021 ».
  const [debut, fin] = String(d.Year ?? '').split(/[–-]/);
  const film = {
    titre: d.Title,
    annee: entier(debut),
    imdbId: d.imdbID,
    tmdbId: null,
    note: Number.isFinite(note) ? note : null,
    source: /** @type {const} */ ('imdb'),
    votes: entier(d.imdbVotes),
    rottenTomatoes: entier(avis('Rotten Tomatoes')),
    metacritic: entier(String(avis('Metacritic') ?? '').split('/')[0]),
    affiche: d.Poster && d.Poster !== 'N/A' ? d.Poster : null,
    lien: `https://www.imdb.com/title/${d.imdbID}/`,
    type: /** @type {Type} */ (serie ? 'serie' : 'film'),
    ...(animeJaponais ? { animeJaponais } : {}),
  };
  if (!serie) return film;
  return { ...film, anneeFin: entier(fin), enCours: fin !== undefined && !entier(fin), saisons: entier(d.totalSeasons) };
}

/**
 * @param {any} m Film ou série TMDB (recherche, détails ou find)
 * @param {string | null} [imdbId]
 * @returns {Film}
 */
export function filmDepuisTmdb(m, imdbId = m.imdb_id ?? null) {
  const note = Number(m.vote_average);
  const serie = m.media_type === 'tv' || (m.name !== undefined && m.title === undefined);
  // Animation japonaise (genre 16, langue ja) : la note d'AniList est préférée (spec 007).
  const genres = m.genre_ids ?? (m.genres ?? []).map((/** @type {any} */ g) => g?.id);
  const animeJaponais = genres.includes(16) && m.original_language === 'ja';
  const film = {
    titre: serie ? m.name : m.title,
    annee: anneeDe(serie ? m.first_air_date : m.release_date),
    imdbId,
    tmdbId: m.id,
    note: m.vote_count > 0 && Number.isFinite(note) ? note : null,
    source: /** @type {const} */ ('tmdb'),
    votes: m.vote_count ?? null,
    rottenTomatoes: null,
    metacritic: null,
    affiche: m.poster_path ? IMAGES_TMDB + m.poster_path : null,
    lien: imdbId ? `https://www.imdb.com/title/${imdbId}/` : `https://www.themoviedb.org/${serie ? 'tv' : 'movie'}/${m.id}`,
    type: /** @type {Type} */ (serie ? 'serie' : 'film'),
    ...(animeJaponais ? { animeJaponais, titreOriginal: serie ? m.original_name : m.original_title } : {}),
  };
  if (!serie) return film;
  const terminee = m.status === 'Ended' || m.status === 'Canceled';
  return {
    ...film,
    anneeFin: terminee ? anneeDe(m.last_air_date) : null,
    enCours: m.status ? !terminee : undefined,
    saisons: m.number_of_seasons ?? null,
  };
}

/** @param {any} m @returns {Candidat} */
const candidatTmdb = (m) => {
  const serie = m.media_type === 'tv';
  return {
    source: 'tmdb',
    id: m.id,
    titre: serie ? m.name : m.title,
    titreOriginal: serie ? m.original_name : m.original_title,
    annee: anneeDe(serie ? m.first_air_date : m.release_date) ?? undefined,
    votes: m.vote_count,
    affiche: m.poster_path ? IMAGES_TMDB + m.poster_path : null,
    type: serie ? 'serie' : 'film',
  };
};

/** @param {any} m @returns {Candidat} */
const candidatOmdb = (m) => ({
  source: 'omdb',
  id: m.imdbID,
  titre: m.Title,
  annee: entier(String(m.Year ?? '').split(/[–-]/)[0]) ?? undefined,
  affiche: m.Poster && m.Poster !== 'N/A' ? m.Poster : null,
  type: m.Type === 'series' ? 'serie' : 'film',
});

/**
 * Note IMDb par OMDb, complétée par l'affiche TMDB ; note TMDB si OMDb ne connaît pas le titre.
 * @param {any} tmdbFilm
 * @param {string | null} imdbId
 * @param {Clients['omdb']} omdb
 * @returns {Promise<Resultat>}
 */
async function completer(tmdbFilm, imdbId, omdb) {
  const deTmdb = filmDepuisTmdb(tmdbFilm, imdbId);
  if (!omdb || !imdbId) return { etat: 'trouve', film: deTmdb };
  const d = await omdb.parId(imdbId);
  if (!d) return { etat: 'trouve', film: deTmdb };
  const film = filmDepuisOmdb(d);
  if (film.note === null) return { etat: 'trouve', film: deTmdb };
  return {
    etat: 'trouve',
    film: {
      ...film,
      tmdbId: tmdbFilm.id,
      affiche: deTmdb.affiche ?? film.affiche,
      ...(deTmdb.animeJaponais ? { animeJaponais: true, titreOriginal: deTmdb.titreOriginal } : {}),
      // TMDB sait mieux si une série est terminée et combien elle a de saisons.
      ...(film.type === 'serie' ? { anneeFin: deTmdb.anneeFin ?? film.anneeFin, enCours: deTmdb.enCours ?? film.enCours, saisons: deTmdb.saisons ?? film.saisons } : {}),
    },
  };
}

/**
 * @param {Demande} demande
 * @param {Clients} clients
 * @returns {Promise<Resultat>}
 */
export async function rechercher(demande, { tmdb, omdb }) {
  const type = demande.type ?? 'film';

  // 1. Identifiants connus
  if (demande.imdbId) {
    if (omdb) {
      const d = await omdb.parId(demande.imdbId);
      if (d) return { etat: 'trouve', film: filmDepuisOmdb(d) };
      if (!tmdb) return { etat: 'introuvable' };
    }
    const m = tmdb ? await tmdb.trouverImdb(demande.imdbId) : null;
    return m ? { etat: 'trouve', film: filmDepuisTmdb(m, demande.imdbId) } : { etat: 'introuvable' };
  }
  if (demande.tmdbId && tmdb) {
    const det = await tmdb.details(demande.tmdbId, type === 'serie' ? 'serie' : 'film');
    return det ? completer(det, det.imdb_id || null, omdb) : { etat: 'introuvable' };
  }
  if (!demande.titre) return { etat: 'introuvable' };

  // 2. Recherche par titre : TMDB d'abord (titres français), sinon OMDb
  if (tmdb) {
    let resultats = await tmdb.chercher(demande.titre, type);
    if (!resultats.length && demande.titreOriginal) resultats = await tmdb.chercher(demande.titreOriginal, type);
    const choix = choisir(/** @type {any} */ (demande), resultats.map(candidatTmdb));
    if (choix.etat === 'incertain') return { etat: 'incertain', candidats: /** @type {Candidat[]} */ (choix.candidats) };
    if (choix.etat === 'introuvable') return choix;
    const candidat = /** @type {Candidat} */ (choix.candidat);
    const brut = resultats.find((m) => m.id === candidat.id && (m.media_type === 'tv') === (candidat.type === 'serie')) ?? resultats.find((m) => m.id === candidat.id);
    const det = await tmdb.details(brut.id, candidat.type);
    if (!omdb) return { etat: 'trouve', film: filmDepuisTmdb(det ?? brut, det?.imdb_id || null) };
    return completer(det ?? brut, det?.imdb_id || null, omdb);
  }

  if (!omdb) return { etat: 'introuvable' };
  const titre = demande.titreOriginal || demande.titre;
  let resultats = await omdb.chercher(titre, demande.annee, type);
  if (!resultats.length && demande.titreOriginal) resultats = await omdb.chercher(demande.titre, demande.annee, type);
  const choix = choisir(/** @type {any} */ (demande), resultats.map(candidatOmdb));
  if (choix.etat === 'incertain') return { etat: 'incertain', candidats: /** @type {Candidat[]} */ (choix.candidats) };
  if (choix.etat === 'introuvable') return choix;
  const d = await omdb.parId(String(choix.candidat.id));
  return d ? { etat: 'trouve', film: filmDepuisOmdb(d) } : { etat: 'introuvable' };
}

/**
 * Note d'une saison : moyenne IMDb de ses épisodes par OMDb, sinon note TMDB de la saison
 * (ou moyenne de ses épisodes notés). Null si aucune source ne la connaît.
 * @param {{ imdbId?: string | null, tmdbId?: number | null }} serie
 * @param {number} numero
 * @param {Clients} clients
 * @param {Date} [aujourdhui]
 * @returns {Promise<NoteSaison | null>}
 */
export async function noteSaison(serie, numero, { tmdb, omdb }, aujourdhui = new Date()) {
  const jour = aujourdhui.toISOString().slice(0, 10);
  if (omdb && serie.imdbId) {
    const d = await omdb.saison(serie.imdbId, numero);
    const episodes = d?.Episodes ?? [];
    const notes = episodes.map((/** @type {any} */ e) => parseFloat(e.imdbRating)).filter(Number.isFinite);
    if (notes.length) {
      const aVenir = episodes.some((/** @type {any} */ e) => !/^\d{4}-\d\d-\d\d$/.test(e.Released) || e.Released > jour);
      return { saison: numero, note: moyenne(notes), source: 'imdb', episodes: notes.length, enCours: aVenir || notes.length < episodes.length };
    }
  }
  if (tmdb && serie.tmdbId) {
    const s = await tmdb.saison(serie.tmdbId, numero);
    if (!s) return null;
    const episodes = s.episodes ?? [];
    const notes = episodes.filter((/** @type {any} */ e) => e.vote_count > 0).map((/** @type {any} */ e) => Number(e.vote_average));
    const note = Number(s.vote_average) > 0 ? Math.round(Number(s.vote_average) * 10) / 10 : moyenne(notes);
    const enCours = episodes.some((/** @type {any} */ e) => !e.air_date || e.air_date > jour);
    return note === null ? null : { saison: numero, note, source: 'tmdb', episodes: notes.length, enCours };
  }
  return null;
}
