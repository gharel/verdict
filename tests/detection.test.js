// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { detecterFilms } from '../src/content/detection.js';

/** @param {string} nom */
function charger(nom) {
  const html = readFileSync(join(process.cwd(), 'tests', 'pages', nom), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('détection', () => {
  it('JSON-LD simple avec identifiant IMDb et affiche', () => {
    expect(detecterFilms(charger('jsonld-simple.html'))).toEqual([
      { titre: 'Inception', titreOriginal: undefined, autresTitres: undefined, annee: 2010, imdbId: 'tt1375666', affiche: 'https://example.org/inception.jpg' },
    ]);
  });

  it('@graph, liste, tableau, entités HTML et doublons', () => {
    const films = detecterFilms(charger('jsonld-graph.html'));
    expect(films.map((f) => [f.titre, f.annee])).toEqual([
      ['Le Fabuleux Destin d’Amélie Poulain', 2001],
      ['Le Dîner de cons', 1998],
      ['Intouchables', 2011],
    ]);
    expect(films[0].titreOriginal).toBe('Amélie');
    expect(films[1].affiche).toBe('https://example.org/diner.jpg');
  });

  it('Open Graph seul', () => {
    expect(detecterFilms(charger('opengraph.html'))).toEqual([
      { titre: 'La Haine', annee: 1995, imdbId: 'tt0113247', affiche: 'https://example.org/haine.jpg' },
    ]);
  });

  it('aucun film', () => {
    expect(detecterFilms(charger('sans-film.html'))).toEqual([]);
  });

  it('JSON-LD invalide ignoré sans erreur', () => {
    const erreur = vi.spyOn(console, 'error');
    expect(detecterFilms(charger('jsonld-invalide.html')).map((f) => f.titre)).toEqual(['Le Parrain']);
    expect(erreur).not.toHaveBeenCalled();
  });

  it('reste autonome (injectée par executeScript)', () => {
    // La fonction est sérialisée : rejouée sans module, elle doit marcher seule.
    const autonome = new Function(`return (${detecterFilms.toString()})`)();
    expect(autonome(charger('jsonld-simple.html'))[0].titre).toBe('Inception');
  });
});
