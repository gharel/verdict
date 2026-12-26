// @vitest-environment jsdom
// Le popup entier avec un navigateur simulé : filtres, titres non reconnus, place gardée au clavier.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTES, NOTES_EN } from '../src/options/notes-version.js';

const lire = (chemin) => readFileSync(join(process.cwd(), chemin), 'utf8');
const page = /<body>([\s\S]*)<\/body>/.exec(lire('src/popup/popup.html'))?.[1] ?? '';
const catalogue = JSON.parse(lire('_locales/fr/messages.json'));
const attendre = () => new Promise((r) => setTimeout(r, 30));
const $ = (s) => /** @type {HTMLElement} */ (document.querySelector(s));

const film = { titre: 'Taxi', annee: 1998, note: 6.1, source: 'imdb', type: 'film', rottenTomatoes: null, metacritic: null, lien: 'https://www.imdb.com/title/tt0152930/' };

/** @param {{ local?: object, selection?: object, films?: any[], mode?: string, reponse?: (m: any) => any }} options */
async function ouvrir({ local = {}, selection, films = [], mode = 'les-deux', reponse = () => ({ etat: 'trouve', film }) }) {
  vi.resetModules();
  document.body.innerHTML = page;
  const envoyes = [];
  globalThis.fetch = /** @type {any} */ (async () => ({ json: async () => catalogue }));
  globalThis.chrome = /** @type {any} */ ({
    i18n: { getMessage: () => '', getUILanguage: () => 'fr' },
    runtime: {
      getURL: (c) => c,
      getManifest: () => ({ version: catalogue.version }),
      openOptionsPage: () => {},
      sendMessage: async (m) => {
        envoyes.push(m);
        if (m.type === 'etat') return { mode, quota: 0, limite: 1000 };
        if (m.type === 'mise-a-jour') return null;
        return reponse(m);
      },
    },
    storage: {
      local: { get: async () => local, set: async () => {} },
      session: { get: async () => (selection ? { selection: { ...selection, temps: Date.now() } } : {}), remove: async () => {}, set: async () => {} },
    },
    tabs: { query: async () => [{ id: 7, url: 'https://cineexemple.example/' }] },
    scripting: { executeScript: async (o) => (o.files ? [] : [{ result: { films, pastilles: false } }]) },
    permissions: { contains: async () => false },
  });
  await import('../src/popup/popup.js');
  await attendre();
  return envoyes;
}

describe('popup', () => {
  beforeEach(() => {
    globalThis.__verdictPastilles = undefined;
  });

  it('liste vide sous un filtre de note : le message suit l’onglet', async () => {
    const serie = { ...film, type: 'serie', note: 6.1 };
    const page = { films: [{ titre: 'Lupin', source: 'titre', index: 0 }], reponse: () => ({ etat: 'trouve', film: serie }) };
    await ouvrir({ ...page, local: { filtre: 8, filtreType: 'serie' } });
    expect($('#aucun-au-dessus').textContent).toBe('Aucune série à 8 ou plus.');
    await ouvrir({ ...page, local: { filtre: 8 } });
    expect($('#aucun-au-dessus').textContent).toBe('Aucun titre à 8 ou plus.');
    await ouvrir({ films: page.films, local: { filtre: 8, filtreType: 'serie' } });
    expect($('#aucun-au-dessus').textContent).toBe('Aucune série reconnue sur cette page.');
  });

  it('un titre cherché par clic droit échappe aux filtres enregistrés', async () => {
    await ouvrir({ local: { filtre: 8, filtreType: 'serie' }, selection: { titre: 'Taxi', annee: 1998 } });
    expect($('#liste').textContent).toContain('Taxi');
    expect($('#liste .note').textContent).toBe('6,1');
    expect($('#aucun-au-dessus').hidden).toBe(true);
  });

  it('aucun titre reconnu : « Titres non reconnus », seul OMDb cité, clé TMDB conseillée', async () => {
    await ouvrir({ mode: 'omdb', local: { filtre: 8 }, films: [{ titre: 'Les Profs', source: 'titre', index: 0 }], reponse: () => ({ etat: 'introuvable' }) });
    expect($('#vide').hidden).toBe(true);
    expect($('#aucun-au-dessus').hidden).toBe(true);
    expect($('#outils').hidden).toBe(true);
    expect($('#non-reconnus-resume').textContent).toBe('Titres non reconnus');
    expect($('#non-reconnus-aide').textContent).toContain('introuvables dans OMDb.');
    expect($('#non-reconnus-aide').textContent).not.toContain('introuvables dans TMDB');
    expect($('#non-reconnus-aide').textContent).toContain('Ajoutez une clé TMDB');
  });

  it('avec la clé TMDB, seul TMDB est cité et rien n’est à ajouter', async () => {
    await ouvrir({ films: [{ titre: 'Les Profs', source: 'titre', index: 0 }], reponse: () => ({ etat: 'introuvable' }) });
    expect($('#non-reconnus-aide').textContent).toContain('introuvables dans TMDB.');
    expect($('#non-reconnus-aide').textContent).not.toContain('OMDb');
    expect($('#non-reconnus-aide').textContent).not.toContain('Ajoutez');
  });

  it('au clavier, la place est gardée après « Notes par saison » et après un choix', async () => {
    const serie = { ...film, type: 'serie', saisons: 2 };
    const envoyes = await ouvrir({
      films: [{ titre: 'Fargo', source: 'site', index: 0 }, { titre: 'Taxi', source: 'site', index: 1 }],
      reponse: (m) => {
        if (m.type === 'saisons') return { etat: 'ok', saisons: [] };
        if (m.type === 'retenir') return { etat: 'trouve', film };
        return m.demande.titre === 'Fargo' ? { etat: 'trouve', film: serie } : { etat: 'incertain', candidats: [{ source: 'tmdb', id: 1, titre: 'Taxi', annee: 1998, type: 'film' }] };
      },
    });
    $('.film__bouton-saisons').focus();
    $('.film__bouton-saisons').click();
    await attendre();
    expect(document.activeElement).toBe($('.film__bouton-saisons'));
    $('.candidats button').focus();
    $('.candidats button').click();
    await attendre();
    expect(document.activeElement?.tagName).toBe('A');
    expect(document.activeElement?.textContent).toBe('Taxi');
    expect(envoyes.find((m) => m.type === 'retenir')?.tabId).toBe(7);
  });
});

describe('notes de version', () => {
  it('la première entrée est la version du manifeste, dans les deux langues', () => {
    const { version } = JSON.parse(lire('manifest.json'));
    expect(NOTES[0].version).toBe(version);
    expect(NOTES_EN.map((n) => n.version)).toEqual(NOTES.map((n) => n.version));
    expect(NOTES.every((n) => n.points.length <= 8)).toBe(true);
  });
});
