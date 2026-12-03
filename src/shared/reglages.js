import { SEUILS, validerSeuils } from './notes.js';

/** Réglages d'affichage par défaut (spec 002 et 003). */
export const REGLAGES_DEFAUT = Object.freeze({
  seuils: SEUILS,
  attenuer: Object.freeze({ actif: false, sous: 6 }),
  modeDefaut: /** @type {'liste' | 'pastilles'} */ ('liste'),
  tousLesSites: false,
  /** Séries cherchées et affichées (spec 005), activé par défaut. */
  series: true,
  /** Notes AniList pour les animés (spec 007), activé par défaut. */
  anilist: true,
});

/**
 * Réglages lus dans le stockage, complétés par les valeurs par défaut.
 * @param {{ get(cles: string[]): Promise<Record<string, any>> }} stockage
 */
export async function lireReglages(stockage) {
  const r = await stockage.get(['seuils', 'attenuer', 'modeDefaut', 'tousLesSites', 'series', 'anilist']);
  return {
    seuils: (r.seuils && validerSeuils(r.seuils)) || REGLAGES_DEFAUT.seuils,
    attenuer: { ...REGLAGES_DEFAUT.attenuer, ...(r.attenuer ?? {}) },
    modeDefaut: r.modeDefaut === 'pastilles' ? 'pastilles' : 'liste',
    tousLesSites: r.tousLesSites === true,
    series: r.series !== false,
    anilist: r.anilist !== false,
  };
}
