/** Seuils par défaut du code couleur (docs/PLAN.md § 5). */
export const SEUILS = Object.freeze({ orange: 5, jaune: 7, vert: 8 });

/** @param {number} note */
const arrondir = (note) => Math.round(note * 10) / 10;

/**
 * Couleur d'une note sur 10 : rouge sous 5, orange de 5 à 6,9, jaune de 7 à 7,9, vert à 8 et plus, gris sans note.
 * @param {number | null | undefined} note
 * @param {{ orange: number, jaune: number, vert: number }} [seuils]
 * @returns {'rouge' | 'orange' | 'jaune' | 'vert' | 'gris'}
 */
export function couleurNote(note, seuils = SEUILS) {
  if (typeof note !== 'number' || !Number.isFinite(note)) return 'gris';
  const n = arrondir(note);
  if (n >= seuils.vert) return 'vert';
  if (n >= seuils.jaune) return 'jaune';
  if (n >= seuils.orange) return 'orange';
  return 'rouge';
}

/**
 * Note écrite à la française, une décimale : 7.63 → « 7,6 ».
 * @param {number | null | undefined} note
 */
export function formaterNote(note) {
  if (typeof note !== 'number' || !Number.isFinite(note)) return '?';
  return arrondir(note).toFixed(1).replace('.', ',');
}
