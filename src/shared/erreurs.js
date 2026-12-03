/**
 * Erreur connue de Verdict. Le motif est un code court, jamais un message contenant une clé ou une URL.
 * Motifs : 'reseau', 'quota', 'quota-tmdb', 'cle-omdb', 'cle-tmdb', 'sans-cle', 'quota-anilist'.
 */
export class ErreurVerdict extends Error {
  /** @param {string} motif */
  constructor(motif) {
    super(motif);
    this.name = 'ErreurVerdict';
    this.motif = motif;
  }
}
