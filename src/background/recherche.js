// Recherche d'un film et de sa note selon les clés disponibles (ADR 0002).
import { choisir } from '../shared/titres.js';
import { IMAGES_TMDB } from './sources.js';

/**
 * @typedef {{
 *   titre: string, annee: number | null, imdbId: string | null, tmdbId: number | null,
 *   note: number | null, source: 'imdb' | 'tmdb', votes: number | null,
 *   rottenTomatoes: number | null, metacritic: number | null, affiche: string | null, lien: string,
 * }} Film
 * @typedef {{ titre?: string, titreOriginal?: string, autresTitres?: string[], annee?: number, imdbId?: string, tmdbId?: number }} Demande
 * @typedef {{ source: 'tmdb' | 'omdb', id: string | number, titre: string, titreOriginal?: string, annee?: number, votes?: number, affiche?: string | null }} Candidat
 * @typedef {{ etat: 'trouve', film: Film } | { etat: 'incertain', candidats: Candidat[] } | { etat: 'introuvable' }} Resultat
 */

/** @param {unknown} v */
const entier = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
/** @param {string | undefined} date */
const anneeDe = (date) => entier(String(date ?? '').slice(0, 4));

/**
 * @param {any} d Réponse OMDb par identifiant
 * @returns {Film}
 */
export function filmDepuisOmdb(d) {
  const note = parseFloat(d.imdbRating);
  /** @param {string} nom */
  const avis = (nom) => d.Ratings?.find((/** @type {any} */ r) => r.Source === nom)?.Value;
  return {
    titre: d.Title,
    annee: entier(d.Year),
    imdbId: d.imdbID,
    tmdbId: null,
    note: Number.isFinite(note) ? note : null,
    source: 'imdb',
    votes: entier(d.imdbVotes),
    rottenTomatoes: entier(avis('Rotten Tomatoes')),
    metacritic: entier(String(avis('Metacritic') ?? '').split('/')[0]),
    affiche: d.Poster && d.Poster !== 'N/A' ? d.Poster : null,
    lien: `https://www.imdb.com/title/${d.imdbID}/`,
  };
}

/**
 * @param {any} m Film TMDB (recherche, détails ou find)
 * @param {string | null} [imdbId]
 * @returns {Film}
 */
export function filmDepuisTmdb(m, imdbId = m.imdb_id ?? null) {
  const note = Number(m.vote_average);
  return {
    titre: m.title,
    annee: anneeDe(m.release_date),
    imdbId,
    tmdbId: m.id,
    note: m.vote_count > 0 && Number.isFinite(note) ? note : null,
    source: 'tmdb',
    votes: m.vote_count ?? null,
    rottenTomatoes: null,
    metacritic: null,
    affiche: m.poster_path ? IMAGES_TMDB + m.poster_path : null,
    lien: imdbId ? `https://www.imdb.com/title/${imdbId}/` : `https://www.themoviedb.org/movie/${m.id}`,
  };
}

/** @param {any} m @returns {Candidat} */
const candidatTmdb = (m) => ({
  source: 'tmdb',
  id: m.id,
  titre: m.title,
  titreOriginal: m.original_title,
  annee: anneeDe(m.release_date) ?? undefined,
  votes: m.vote_count,
  affiche: m.poster_path ? IMAGES_TMDB + m.poster_path : null,
});

/** @param {any} m @returns {Candidat} */
const candidatOmdb = (m) => ({
  source: 'omdb',
  id: m.imdbID,
  titre: m.Title,
  annee: entier(m.Year) ?? undefined,
  affiche: m.Poster && m.Poster !== 'N/A' ? m.Poster : null,
});

/**
 * Note IMDb par OMDb, complétée par l'affiche TMDB ; note TMDB si OMDb ne connaît pas le film.
 * @param {any} tmdbFilm
 * @param {string | null} imdbId
 * @param {ReturnType<typeof import('./sources.js').clientOmdb> | null} omdb
 * @returns {Promise<Resultat>}
 */
async function completer(tmdbFilm, imdbId, omdb) {
  const deTmdb = filmDepuisTmdb(tmdbFilm, imdbId);
  if (!omdb || !imdbId) return { etat: 'trouve', film: deTmdb };
  const d = await omdb.parId(imdbId);
  if (!d) return { etat: 'trouve', film: deTmdb };
  const film = filmDepuisOmdb(d);
  if (film.note === null) return { etat: 'trouve', film: deTmdb };
  return { etat: 'trouve', film: { ...film, tmdbId: tmdbFilm.id, affiche: deTmdb.affiche ?? film.affiche } };
}

/**
 * @param {Demande} demande
 * @param {{ tmdb: ReturnType<typeof import('./sources.js').clientTmdb> | null, omdb: ReturnType<typeof import('./sources.js').clientOmdb> | null }} clients
 * @returns {Promise<Resultat>}
 */
export async function rechercher(demande, { tmdb, omdb }) {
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
    const det = await tmdb.details(demande.tmdbId);
    return det ? completer(det, det.imdb_id || null, omdb) : { etat: 'introuvable' };
  }
  if (!demande.titre) return { etat: 'introuvable' };

  // 2. Recherche par titre : TMDB d'abord (titres français), sinon OMDb
  if (tmdb) {
    let resultats = await tmdb.chercher(demande.titre);
    if (!resultats.length && demande.titreOriginal) resultats = await tmdb.chercher(demande.titreOriginal);
    const choix = choisir(/** @type {any} */ (demande), resultats.map(candidatTmdb));
    if (choix.etat === 'incertain') return { etat: 'incertain', candidats: /** @type {Candidat[]} */ (choix.candidats) };
    if (choix.etat === 'introuvable') return choix;
    const brut = resultats.find((m) => m.id === choix.candidat.id);
    if (!omdb) return { etat: 'trouve', film: filmDepuisTmdb(brut, null) };
    const det = await tmdb.details(brut.id);
    return completer(det ?? brut, det?.imdb_id || null, omdb);
  }

  if (!omdb) return { etat: 'introuvable' };
  const titre = demande.titreOriginal || demande.titre;
  let resultats = await omdb.chercher(titre, demande.annee);
  if (!resultats.length && demande.titreOriginal) resultats = await omdb.chercher(demande.titre, demande.annee);
  const choix = choisir(/** @type {any} */ (demande), resultats.map(candidatOmdb));
  if (choix.etat === 'incertain') return { etat: 'incertain', candidats: /** @type {Candidat[]} */ (choix.candidats) };
  if (choix.etat === 'introuvable') return choix;
  const d = await omdb.parId(String(choix.candidat.id));
  return d ? { etat: 'trouve', film: filmDepuisOmdb(d) } : { etat: 'introuvable' };
}
