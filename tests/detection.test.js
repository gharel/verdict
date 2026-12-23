// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import '../src/content/detection.js';

const v = globalThis.__verdict;

/** Page de test servie à une adresse donnée (les adaptateurs lisent le nom d'hôte). */
function charger(nom, url = 'https://example.org/page') {
  const html = readFileSync(join(process.cwd(), 'tests', 'pages', nom), 'utf8');
  return new JSDOM(html, { url }).window.document;
}
/** @param {any[]} films */
const titres = (films) => films.map((f) => (f.annee ? `${f.titre} (${f.annee})` : f.titre));

describe('noms de sites', () => {
  it.each([
    ['cineexemple.example', 'cineexemple', undefined],
    ['www.cineexemple.test', 'cineexemple', undefined],
    ['netflix-2.example', 'netflix-2', 'netflix'],
    ['www.amazon.co.uk', 'amazon', 'amazon'],
    ['www.netflix.com', 'netflix', 'netflix'],
    ['www.allocine.fr', 'allocine', 'allocine'],
    ['netflixage.example', 'netflixage', undefined],
    ['example.org', 'example', undefined],
  ])('%s', (hote, nom, cle) => {
    expect(v.nomSite(hote)).toBe(nom);
    const c = v.cleSite(hote);
    expect(v.sites.includes(c) ? c : undefined).toBe(cle);
  });

  it('seuls des sites légaux sont nommés : les autres se reconnaissent à leur structure', () => {
    expect([...v.sites].sort()).toEqual(['allocine', 'amazon', 'canalplus', 'disneyplus', 'letterboxd', 'netflix', 'primevideo', 'senscritique']);
  });
});

describe('titre et année', () => {
  it.each([
    ['Inception (2010)', { titre: 'Inception', annee: 2010 }],
    ['L’Odyssée (2026)', { titre: 'L’Odyssée', annee: 2026 }],
    ['Prix (1250)', null],
    ['Inception', null],
    ['Inception (2010) et Le Parrain (1972)', null],
  ])('%s', (texte, attendu) => {
    expect(v.titreAnnee(texte) ?? null).toEqual(attendu);
  });
});

describe('données structurées (0.1)', () => {
  it('JSON-LD simple avec identifiant IMDb et affiche', () => {
    const [f] = v.detecter(charger('jsonld-simple.html'));
    expect(f).toMatchObject({ titre: 'Inception', annee: 2010, imdbId: 'tt1375666', affiche: 'https://example.org/inception.jpg' });
  });

  it('@graph, liste, tableau, entités HTML et doublons', () => {
    const films = v.detecter(charger('jsonld-graph.html'));
    expect(titres(films).slice(0, 3)).toEqual(['Le Fabuleux Destin d’Amélie Poulain (2001)', 'Le Dîner de cons (1998)', 'Intouchables (2011)']);
    expect(films[0].titreOriginal).toBe('Amélie');
    expect(films[1].affiche).toBe('https://example.org/diner.jpg');
  });

  it('Open Graph seul', () => {
    expect(v.detecter(charger('opengraph.html'))[0]).toMatchObject({ titre: 'La Haine', annee: 1995, imdbId: 'tt0113247' });
  });

  it('aucun film', () => {
    expect(v.detecter(charger('sans-film.html'))).toEqual([]);
  });

  it('JSON-LD invalide ignoré sans erreur', () => {
    const erreur = vi.spyOn(console, 'error');
    expect(titres(v.detecter(charger('jsonld-invalide.html')))).toEqual(['Le Parrain (1972)']);
    expect(erreur).not.toHaveBeenCalled();
  });
});

describe('détection générique (0.2)', () => {
  it('« Titre (année) » : éléments les plus courts, phrases et années absurdes ignorées', () => {
    const films = v.detecter(charger('article.html'));
    expect(titres(films)).toEqual(['Intouchables (2011)', 'La Haine (1995)', 'Le Dîner de cons (1998)', 'Les Visiteurs (1993)', 'Inception (2010)']);
    expect(films[0].ancre.tagName).toBe('B');
  });

  it('affiches : proportions d’affiche, bruit retiré, sans dimensions seulement avec une année', () => {
    expect(titres(v.detecter(charger('affiches.html')))).toEqual(['Le Parrain', 'Inception (2010)']);
  });

  it('limite le nombre de films', () => {
    expect(v.detecter(charger('article.html'), { limite: 2 })).toHaveLength(2);
  });
});

describe('adaptateurs (0.4)', () => {
  it('modèle DLE reconnu à sa structure, quel que soit le nom du site, sans doublon', () => {
    for (const url of ['https://cineexemple.example/film-en-streaming/', 'https://cineexemple.test/', 'https://cineexemple-pro.example/']) {
      const films = v.detecter(charger('dle.html', url));
      expect(titres(films)).toEqual(['L\'Odyssée (2026)', 'Inception (2010)', 'Le Parrain (1972)']);
      expect(films[0].source).toBe('site');
      expect(films[0].carte.classList.contains('mov-i')).toBe(true);
      // Inception est aussi dans la colonne latérale : deuxième occurrence gardée pour sa pastille.
      expect(films[1].autres?.map((a) => a.className)).toEqual(['mov-side-title']);
    }
  });

  it('Allociné : titre de la carte et année de sortie', () => {
    const films = v.detecter(charger('allocine.html', 'https://www.allocine.fr/film/aucinema/'));
    expect(titres(films)).toEqual(['Il faut brûler Maman (2026)', 'L\'Odyssée (2026)']);
  });

  it('Netflix : libellés des vignettes', () => {
    const films = v.detecter(charger('netflix.html', 'https://www.netflix.com/browse'));
    expect(titres(films)).toEqual(['Le Grinch', 'Jurassic World : Renaissance']);
  });

  it('Letterboxd : attributs data-item-name et data-film-name', () => {
    const films = v.detecter(charger('letterboxd.html', 'https://letterboxd.com/films/popular/'));
    expect(titres(films)).toEqual(['Inception (2010)', 'The Godfather (1972)']);
  });

  it('adaptateur cassé : retombe sur la détection générique sans erreur', () => {
    const doc = charger('dle.html', 'https://cineexemple.example/');
    const original = doc.querySelectorAll.bind(doc);
    doc.querySelectorAll = (sel) => {
      if (String(sel).includes('mov')) throw new Error('structure changée');
      return original(sel);
    };
    expect(titres(v.detecter(doc))).toContain('Inception (2010)');
  });
});

describe('popup', () => {
  it('detecterPourPopup renvoie des données sérialisables et reperer ne casse rien', () => {
    document.documentElement.innerHTML = readFileSync(join(process.cwd(), 'tests', 'pages', 'article.html'), 'utf8');
    const films = v.detecterPourPopup();
    expect(films[0]).toEqual(expect.objectContaining({ titre: 'Intouchables', annee: 2011, index: 0, reperable: true }));
    expect(() => JSON.stringify(films)).not.toThrow();
    Element.prototype.scrollIntoView = vi.fn();
    v.reperer(0);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});

describe('modèle DLE, structure réelle (0.5)', () => {
  it('année des cartes dans « Date de sortie », titre complet du carrousel dans l’alt, titre original', () => {
    const films = v.detecter(charger('dle-reel.html', 'https://cineexemple.example/film-en-streaming/'));
    const parTitre = Object.fromEntries(films.map((f) => [f.titre, f]));
    expect(parTitre['L\'Odyssée']).toMatchObject({ annee: 2026, type: 'film' });
    expect(parTitre['L\'Odyssée'].titreOriginal).toBe('The Odyssey');
    expect(parTitre['Street Fighter']).toMatchObject({ annee: 2026, type: 'film' });
    expect(films.every((f) => !/cineexemple/i.test(f.titre))).toBe(true);
  });
});

describe('animés, thème Madara (spec 007)', () => {
  it.each([
    ['Shin Tennis no Ouji-sama: U-17 WORLD CUP S2', { titre: 'Shin Tennis no Ouji-sama: U-17 WORLD CUP', saison: 2 }],
    ['Tantei wa mou, Shindeiru. 2', { titre: 'Tantei wa mou, Shindeiru.', saison: 2 }],
    ['Magic Knight Rayearth (2026) (VF)', { titre: 'Magic Knight Rayearth', annee: 2026, saison: undefined }],
    ['Paw and Palaces (JAP)', { titre: 'Paw and Palaces', saison: undefined }],
    ['Kikansha no Mahou wa Tokubetsu desu 2nd Season', { titre: 'Kikansha no Mahou wa Tokubetsu desu', saison: 2 }],
    ["A Returner's Magic Should be Special Season 2", { titre: "A Returner's Magic Should be Special", saison: 2 }],
    ['Spy x Family Saison 3 (VOSTFR)', { titre: 'Spy x Family', saison: 3 }],
    ['帰還者の魔法は特別です 第2期', { titre: '帰還者の魔法は特別です', saison: 2 }],
    ['Kaiju No. 8', { titre: 'Kaiju No. 8', saison: undefined }],
    ['Mob Psycho 100', { titre: 'Mob Psycho 100', saison: undefined }],
    ['86', { titre: '86', saison: undefined }],
    ['Shingeki no Kyojin: The Final Season Part 2', { titre: 'Shingeki no Kyojin: The Final Season Part 2', saison: undefined }],
  ])('%s', (brut, attendu) => {
    expect(v.titreAnime(brut)).toMatchObject(attendu);
  });

  it('accueil : titres nettoyés, saisons, doublons VF et VOSTFR fusionnés, type animé', () => {
    const films = v.detecter(charger('madara.html', 'https://animes.example/accueil/'));
    expect(films.map((f) => [f.titre, f.annee, f.saison])).toEqual([
      ['A Returner’s Magic Should Be Special', undefined, 2],
      ['Shin Tennis no Ouji-sama: U-17 WORLD CUP', undefined, 2],
      ['Tensei Shitara Ken Deshita', undefined, 2],
      ['Paw and Palaces', undefined, undefined],
      ['Magic Knight Rayearth', 2026, undefined],
      ['Tantei wa mou, Shindeiru.', undefined, 2],
      ['DARK MACHINE: The Animation', undefined, undefined],
      ['Kaiju No. 8', undefined, undefined],
    ]);
    expect(films.every((f) => f.type === 'anime' && f.source === 'site')).toBe(true);
    expect(films[2].autresTitres).toEqual(['Tensei Shitara Ken Deshita 2']);
  });

  it('reconnu par sa structure sur un autre site, sans les noms de fichiers des vignettes', () => {
    const films = v.detecter(charger('madara.html', 'https://animes.example/'));
    expect(films).toHaveLength(8);
    expect(films.some((f) => /thumb_/.test(f.titre))).toBe(false);
  });

  it('fiche : titres romaji, anglais, japonais et année de début', () => {
    const [f, ...reste] = v.detecter(charger('madara-fiche.html', 'https://animes.example/anime/x/'));
    expect(reste).toEqual([]);
    expect(f).toMatchObject({ titre: 'A Returner’s Magic Should Be Special', annee: 2026, saison: 2, type: 'anime' });
    expect(f.autresTitres).toEqual([
      'Kikansha no Mahou wa Tokubetsu desu 2nd Season',
      "A Returner's Magic Should be Special Season 2",
      '帰還者の魔法は特別です 第2期',
      'A Returner’s Magic Should Be Special 2',
    ]);
    expect(f.ancre?.tagName).toBe('H1');
  });
});
