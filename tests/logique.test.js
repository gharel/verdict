import { describe, expect, it } from 'vitest';
import { couleurNote, formaterNote } from '../src/shared/notes.js';
import { choisir, lireSelection, normaliser, similarite } from '../src/shared/titres.js';
import { modeSources, typeCleTmdb } from '../src/shared/cles.js';
import { depuisCatalogue } from '../src/shared/i18n.js';

describe('code couleur', () => {
  it.each([
    [0, 'rouge'],
    [4.9, 'rouge'],
    [4.94, 'rouge'],
    [4.96, 'orange'],
    [5, 'orange'],
    [6.9, 'orange'],
    [7, 'jaune'],
    [7.9, 'jaune'],
    [8, 'vert'],
    [9.3, 'vert'],
  ])('%s → %s', (note, couleur) => expect(couleurNote(note)).toBe(couleur));

  it('gris sans note', () => {
    expect(couleurNote(null)).toBe('gris');
    expect(couleurNote(undefined)).toBe('gris');
    expect(couleurNote(Number.NaN)).toBe('gris');
  });

  it('seuils personnalisés', () => expect(couleurNote(6, { orange: 4, jaune: 6, vert: 9 })).toBe('jaune'));

  it('écrit la note avec une virgule et une décimale', () => {
    expect(formaterNote(7.63)).toBe('7,6');
    expect(formaterNote(8)).toBe('8,0');
    expect(formaterNote(7.95)).toBe('8,0');
    expect(formaterNote(null)).toBe('?');
  });
});

describe('titres', () => {
  it('normalise accents, ponctuation et article de tête', () => {
    expect(normaliser('Le Fabuleux Destin d’Amélie Poulain')).toBe('fabuleux destin d amelie poulain');
    expect(normaliser("L'Auberge espagnole")).toBe('auberge espagnole');
    expect(normaliser('The Matrix')).toBe('matrix');
    expect(normaliser('Mission : Impossible')).toBe('mission impossible');
    expect(normaliser('Les Visiteurs')).toBe('visiteurs');
  });

  it('mesure la ressemblance', () => {
    expect(similarite('inception', 'inception')).toBe(1);
    expect(similarite('parrain', 'parrain 2')).toBe(0);
    expect(similarite('rocky ii', 'rocky 2')).toBeGreaterThan(0);
    expect(similarite(normaliser('Astérix & Obélix : Mission Cléopâtre'), normaliser('Astérix et Obélix - Mission Cléopâtre'))).toBe(1);
    expect(similarite('star wars episode iv nouvel espoir', 'star wars episode iv un nouvel espoir')).toBeGreaterThan(0.85);
    expect(similarite('abc', 'xyz')).toBe(0);
  });

  const candidats = [
    { id: 1, titre: 'Le Parrain', titreOriginal: 'The Godfather', annee: 1972, votes: 20000 },
    { id: 2, titre: 'Le Parrain, 2e partie', titreOriginal: 'The Godfather Part II', annee: 1974, votes: 12000 },
    { id: 3, titre: 'Le Parrain, 3e partie', annee: 1990, votes: 6000 },
  ];

  it('trouve le film avec titre et année', () => {
    expect(choisir({ titre: 'Le Parrain', annee: 1972 }, candidats)).toEqual({ etat: 'trouve', candidat: candidats[0] });
  });

  it('accepte un an d’écart', () => {
    expect(choisir({ titre: 'Le Parrain', annee: 1973 }, candidats)).toMatchObject({ etat: 'trouve', candidat: { id: 1 } });
  });

  it('refuse deux ans d’écart', () => {
    expect(choisir({ titre: 'Le Parrain', annee: 1980 }, candidats)).toEqual({ etat: 'introuvable' });
  });

  it('reconnaît le titre original', () => {
    expect(choisir({ titre: 'The Godfather' }, candidats)).toMatchObject({ etat: 'trouve', candidat: { id: 1 } });
  });

  it('incertain : homonymes aussi plausibles, sans année', () => {
    const bal = [
      { id: 10, titre: 'Le Bal', annee: 1931, votes: 40 },
      { id: 11, titre: 'Le Bal', annee: 1983, votes: 300 },
      { id: 12, titre: 'Le Bal', annee: 2011, votes: 25 },
    ];
    const r = choisir({ titre: 'Le Bal' }, bal);
    expect(r.etat).toBe('incertain');
    expect(r.etat === 'incertain' && r.candidats.map((c) => c.id)).toEqual([11, 10, 12]);
  });

  it('un homonyme très connu l’emporte sur des inconnus', () => {
    const inception = [
      { id: 27205, titre: 'Inception', annee: 2010, votes: 38000 },
      { id: 99, titre: 'Inception', annee: 2014, votes: 3 },
    ];
    expect(choisir({ titre: 'Inception' }, inception)).toMatchObject({ etat: 'trouve', candidat: { id: 27205 } });
  });

  it('introuvable : titre trop différent', () => {
    expect(choisir({ titre: 'Intouchables' }, candidats)).toEqual({ etat: 'introuvable' });
    expect(choisir({ titre: '' }, candidats)).toEqual({ etat: 'introuvable' });
  });

  it('lit une sélection', () => {
    expect(lireSelection('  « Inception (2010) »  ')).toEqual({ titre: 'Inception', annee: 2010 });
    expect(lireSelection('Le Parrain')).toEqual({ titre: 'Le Parrain' });
    expect(lireSelection('   ')).toBeNull();
    expect(lireSelection('x'.repeat(400))?.titre.length).toBe(150);
  });
});

describe('clés', () => {
  it('reconnaît une clé TMDB v3 ou v4', () => {
    expect(typeCleTmdb('0123456789abcdef0123456789ABCDEF')).toBe('v3');
    expect(typeCleTmdb(' eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ4In0.abc-_123 ')).toBe('v4');
    expect(typeCleTmdb('n’importe quoi')).toBeNull();
    expect(typeCleTmdb('')).toBeNull();
  });

  it('déduit les sources utilisables', () => {
    expect(modeSources({ omdb: 'a', tmdb: 'b' })).toBe('les-deux');
    expect(modeSources({ omdb: 'a', tmdb: '  ' })).toBe('omdb');
    expect(modeSources({ tmdb: 'b' })).toBe('tmdb');
    expect(modeSources({})).toBeNull();
    expect(modeSources(undefined)).toBeNull();
  });
});

describe('textes de secours', () => {
  const catalogue = {
    modePastilles: { message: 'Pastilles sur la page' },
    nonReconnus: { message: '$N$ titres de la page non reconnus', placeholders: { n: { content: '$1' } } },
  };
  it('message simple, paramètre, clé absente', () => {
    expect(depuisCatalogue(catalogue, 'modePastilles', [])).toBe('Pastilles sur la page');
    expect(depuisCatalogue(catalogue, 'nonReconnus', ['3'])).toBe('3 titres de la page non reconnus');
    expect(depuisCatalogue(catalogue, 'absent', [])).toBe('');
  });
});
