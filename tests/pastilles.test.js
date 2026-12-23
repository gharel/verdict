// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/content/detection.js';
import { validerSeuils, lireNombre } from '../src/shared/notes.js';
import { REGLAGES_DEFAUT, lireReglages } from '../src/shared/reglages.js';
import { autresDomaines, origineDepuisSaisie, scriptsPastilles } from '../src/shared/pastilles.js';
import { stockageFactice } from './stockage-factice.js';

const code = readFileSync(join(process.cwd(), 'src', 'content', 'pastilles.js'), 'utf8');
const attendre = () => new Promise((r) => setTimeout(r, 20));

describe('seuils', () => {
  it('nombres à la française', () => {
    expect(lireNombre('6,5')).toBe(6.5);
    expect(lireNombre(' 7 ')).toBe(7);
    expect(Number.isNaN(lireNombre('abc')) || lireNombre('abc') === null).toBe(true);
  });
  it.each([
    [{ orange: '5', jaune: '7', vert: '8' }, { orange: 5, jaune: 7, vert: 8 }],
    [{ orange: '4,5', jaune: '6,5', vert: '8,5' }, { orange: 4.5, jaune: 6.5, vert: 8.5 }],
    [{ orange: '7', jaune: '7', vert: '8' }, null],
    [{ orange: '5', jaune: '9', vert: '8' }, null],
    [{ orange: '-1', jaune: '7', vert: '8' }, null],
    [{ orange: '5', jaune: '7', vert: '11' }, null],
    [{ orange: '5', jaune: '', vert: '8' }, null],
  ])('%j', (saisis, attendu) => expect(validerSeuils(/** @type {any} */ (saisis))).toEqual(attendu));
});

describe('réglages', () => {
  it('valeurs par défaut', async () => {
    expect(await lireReglages(stockageFactice())).toEqual({ ...REGLAGES_DEFAUT, attenuer: { ...REGLAGES_DEFAUT.attenuer } });
  });
  it('valeurs enregistrées, seuils invalides ignorés', async () => {
    const s = stockageFactice();
    await s.set({ seuils: { orange: 9, jaune: 7, vert: 8 }, attenuer: { actif: true }, modeDefaut: 'pastilles', tousLesSites: true });
    const r = await lireReglages(s);
    expect(r.seuils).toEqual(REGLAGES_DEFAUT.seuils);
    expect(r.attenuer).toEqual({ actif: true, sous: 6 });
    expect(r.modeDefaut).toBe('pastilles');
    expect(r.tousLesSites).toBe(true);
  });
});

describe('enregistrement du script de pastilles', () => {
  const sites = { 'https://cineexemple.example': 'pastilles', 'https://www.allocine.fr': 'pastilles', 'https://www.netflix.com': 'liste' };
  it('seulement les sites dont l’autorisation est accordée', () => {
    expect(scriptsPastilles({ sites, tousLesSites: false, accordees: ['https://cineexemple.example/*'] })).toEqual({ matches: ['https://cineexemple.example/*'], excludeMatches: [] });
    expect(scriptsPastilles({ sites, tousLesSites: false, accordees: [] }).matches).toEqual([]);
  });
  it('tous les sites, sauf ceux passés en liste', () => {
    expect(scriptsPastilles({ sites, tousLesSites: true, accordees: ['https://*/*', 'http://*/*'] })).toEqual({
      matches: ['https://*/*', 'http://*/*'],
      excludeMatches: ['https://www.netflix.com/*'],
    });
  });
  it('tous les sites sans l’autorisation : retombe sur les sites choisis', () => {
    expect(scriptsPastilles({ sites, tousLesSites: true, accordees: ['https://www.allocine.fr/*'] }).matches).toEqual(['https://www.allocine.fr/*']);
  });
  it('autres domaines du même site', () => {
    const cleSite = globalThis.__verdict.cleSite;
    expect(autresDomaines({ 'https://cineexemple.example': 'pastilles', 'https://www.allocine.fr': 'pastilles' }, 'https://cineexemple.test', cleSite)).toEqual(['https://cineexemple.example']);
    expect(autresDomaines({ 'https://cineexemple.example': 'liste' }, 'https://cineexemple.test', cleSite)).toEqual([]);
    expect(autresDomaines({ 'https://www.allocine.fr': 'pastilles' }, 'https://example.org', cleSite)).toEqual([]);
  });
});

describe('site saisi dans les options', () => {
  it.each([
    ['cineexemple.example', 'https://cineexemple.example'],
    [' www.allocine.fr/film/aucinema/ ', 'https://www.allocine.fr'],
    ['https://cineexemple-pro.example/serie/x.html', 'https://cineexemple-pro.example'],
    ['http://localhost:5173/page', 'http://localhost:5173'],
    ['cineexemple', null],
    ['ftp://cineexemple.example', null],
    ['chrome://extensions', null],
    ['cine exemple.co', null],
    ['', null],
  ])('%j', (saisie, attendu) => expect(origineDepuisSaisie(saisie)).toBe(attendu));
});

describe('pastilles sur la page', () => {
  /** @type {Record<string, any>} */
  const reponses = {
    'Inception|2010': { etat: 'trouve', film: { titre: 'Inception', annee: 2010, note: 8.8, source: 'imdb', imdbId: 'tt1375666', votes: 2600000, rottenTomatoes: 87, metacritic: 74, lien: 'https://www.imdb.com/title/tt1375666/' } },
    'La Haine|1995': { etat: 'trouve', film: { titre: 'La Haine', annee: 1995, note: 4.2, source: 'imdb', imdbId: 'tt0113247', lien: 'https://www.imdb.com/title/tt0113247/' } },
    'Les Visiteurs|1993': { etat: 'incertain', candidats: [] },
  };
  const envoyes = [];

  function demarrer(reglages = {}) {
    document.body.innerHTML = `<ul>
      <li><b>Inception (2010)</b></li><li><b>La Haine (1995)</b></li><li><b>Les Visiteurs (1993)</b></li><li><b>Inconnu (1999)</b></li></ul>`;
    envoyes.length = 0;
    globalThis.chrome = /** @type {any} */ ({
      i18n: { getMessage: (cle, v = []) => `${cle}:${v.join(',')}` },
      runtime: {
        sendMessage: vi.fn(async (m) => {
          envoyes.push(m);
          if (m.type === 'textes') return {};
          if (m.type === 'reglages') return { seuils: { orange: 5, jaune: 7, vert: 8 }, attenuer: { actif: false, sous: 6 }, ...reglages };
          return reponses[`${m.demande.titre}|${m.demande.annee}`] ?? { etat: 'introuvable' };
        }),
      },
    });
    new Function(code)();
  }
  afterEach(() => globalThis.__verdictPastilles?.arreter());

  it('pose une pastille par film trouvé, grise pour un film à confirmer, rien pour un introuvable', async () => {
    demarrer();
    await attendre();
    const hotes = document.querySelectorAll('[data-verdict]');
    expect(hotes).toHaveLength(3);
    expect(hotes[2].previousElementSibling?.textContent).toBe('Les Visiteurs (1993)');
    expect(hotes[0].previousElementSibling?.textContent).toBe('Inception (2010)');
    expect(document.querySelector('[data-verdict]')).not.toBeNull();
    expect(envoyes.filter((m) => m.type === 'chercher').map((m) => Object.keys(m.demande).sort())).toEqual(
      Array(4).fill(['annee', 'autresTitres', 'imdbId', 'saison', 'titre', 'titreOriginal', 'type']),
    );
  });

  it('après un choix dans Verdict, la pastille « ? » devient la note sans recharger la page', async () => {
    demarrer();
    await attendre();
    const avant = reponses['Les Visiteurs|1993'];
    reponses['Les Visiteurs|1993'] = reponses['Inception|2010'];
    await globalThis.__verdictPastilles.actualiser();
    reponses['Les Visiteurs|1993'] = avant;
    const hotes = document.querySelectorAll('[data-verdict]');
    expect(hotes).toHaveLength(3);
    expect(envoyes.filter((m) => m.demande?.titre === 'Les Visiteurs')).toHaveLength(2);
    // Plus rien à confirmer : un second appel ne redemande rien.
    const total = envoyes.length;
    await globalThis.__verdictPastilles.actualiser();
    expect(envoyes.length).toBe(total);
  });

  it('atténue les films sous le seuil, et arreter remet la page en l’état', async () => {
    demarrer({ attenuer: { actif: true, sous: 6 } });
    await attendre();
    const haine = /** @type {HTMLElement} */ (document.querySelectorAll('b')[1]);
    expect(haine.style.opacity).toBe('0.35');
    expect(/** @type {HTMLElement} */ (document.querySelectorAll('b')[0]).style.opacity).toBe('');
    globalThis.__verdictPastilles.arreter();
    expect(haine.style.opacity).toBe('');
    expect(document.querySelectorAll('[data-verdict]')).toHaveLength(0);
    expect(globalThis.__verdictPastilles).toBeUndefined();
  });

  it('ne se relance pas sur ses propres pastilles, mais voit les films ajoutés', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    demarrer();
    await vi.advanceTimersByTimeAsync(1000);
    const avant = envoyes.length;
    await vi.advanceTimersByTimeAsync(1000);
    expect(envoyes.length).toBe(avant);
    const li = document.createElement('li');
    li.innerHTML = '<b>Inception (2010)</b> et <b>Le Parrain (1972)</b>';
    document.querySelector('ul')?.append(li);
    await vi.advanceTimersByTimeAsync(1000);
    // Inception est déjà en mémoire : seule la nouvelle recherche part.
    expect(envoyes.slice(avant).map((m) => m.demande?.titre)).toEqual(['Le Parrain']);
    expect(document.querySelectorAll('[data-verdict]')).toHaveLength(4);
    vi.useRealTimers();
  });

  it('s’arrête sans erreur si l’extension a été rechargée', async () => {
    demarrer();
    globalThis.chrome.runtime.sendMessage = async () => {
      throw new Error('Extension context invalidated.');
    };
    globalThis.__verdictPastilles.arreter();
    new Function(code)();
    await attendre();
    expect(globalThis.__verdictPastilles).toBeUndefined();
  });
});
