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
 * Note à une décimale, virgule en français, point en anglais : 7.63 → « 7,6 » ou « 7.6 ».
 * @param {number | null | undefined} note @param {'fr' | 'en'} [langue]
 */
export function formaterNote(note, langue = 'fr') {
  if (typeof note !== 'number' || !Number.isFinite(note)) return '?';
  const texte = arrondir(note).toFixed(1);
  return langue === 'en' ? texte : texte.replace('.', ',');
}

/**
 * Nombre saisi à la française ou non : « 6,5 » → 6.5 ; NaN si illisible.
 * @param {string | number} v
 */
export function lireNombre(v) {
  const t = String(v ?? '').trim().replace(',', '.');
  return t === '' ? Number.NaN : Number(t);
}

/**
 * Seuils valides (0 à 10, strictement croissants), ou null.
 * @param {{ orange: unknown, jaune: unknown, vert: unknown }} s
 * @returns {{ orange: number, jaune: number, vert: number } | null}
 */
export function validerSeuils(s) {
  const v = { orange: lireNombre(/** @type {any} */ (s?.orange)), jaune: lireNombre(/** @type {any} */ (s?.jaune)), vert: lireNombre(/** @type {any} */ (s?.vert)) };
  const bornes = Object.values(v).every((n) => Number.isFinite(n) && n >= 0 && n <= 10);
  return bornes && v.orange < v.jaune && v.jaune < v.vert ? v : null;
}
