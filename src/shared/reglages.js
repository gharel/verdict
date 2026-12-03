import { SEUILS, validerSeuils } from './notes.js';

/** Réglages d'affichage par défaut (spec 002 et 003). */
export const REGLAGES_DEFAUT = Object.freeze({
  seuils: SEUILS,
  attenuer: Object.freeze({ actif: false, sous: 6 }),
  modeDefaut: /** @type {'liste' | 'pastilles'} */ ('liste'),
  tousLesSites: false,
});

/**
 * Réglages lus dans le stockage, complétés par les valeurs par défaut.
 * @param {{ get(cles: string[]): Promise<Record<string, any>> }} stockage
 */
export async function lireReglages(stockage) {
  const r = await stockage.get(['seuils', 'attenuer', 'modeDefaut', 'tousLesSites']);
  return {
    seuils: (r.seuils && validerSeuils(r.seuils)) || REGLAGES_DEFAUT.seuils,
    attenuer: { ...REGLAGES_DEFAUT.attenuer, ...(r.attenuer ?? {}) },
    modeDefaut: r.modeDefaut === 'pastilles' ? 'pastilles' : 'liste',
    tousLesSites: r.tousLesSites === true,
  };
}
