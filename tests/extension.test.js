// Contrôles du paquet : manifeste, textes traduits, fichiers référencés.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const racine = process.cwd();
const lire = (chemin) => readFileSync(join(racine, chemin), 'utf8');
const manifeste = JSON.parse(lire('manifest.json'));
const messages = JSON.parse(lire('_locales/fr/messages.json'));
const MOTIFS = ['reseau', 'quota', 'quota-tmdb', 'cle-omdb', 'cle-tmdb', 'sans-cle', 'inconnu'];

/** Tous les fichiers .js et .html de src/. */
function sources(dossier = 'src') {
  return readdirSync(join(racine, dossier), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dossier, e.name)) : /\.(js|html)$/.test(e.name) ? [join(dossier, e.name)] : [],
  );
}

describe('manifeste', () => {
  it('Manifest V3, permissions limitées à la spec 001', () => {
    expect(manifeste.manifest_version).toBe(3);
    expect(manifeste.permissions.sort()).toEqual(['activeTab', 'contextMenus', 'scripting', 'storage']);
    expect(manifeste.host_permissions.sort()).toEqual(['https://api.themoviedb.org/*', 'https://www.omdbapi.com/*']);
    expect(manifeste.content_scripts).toBeUndefined();
    expect(manifeste.version).toBe(JSON.parse(lire('package.json')).version);
  });

  it('tous les fichiers référencés existent', () => {
    const chemins = [
      ...Object.values(manifeste.icons),
      ...Object.values(manifeste.action.default_icon),
      manifeste.action.default_popup,
      manifeste.background.service_worker,
      manifeste.options_ui.page,
    ];
    for (const c of chemins) expect(existsSync(join(racine, c)), c).toBe(true);
  });
});

describe('textes', () => {
  it('noms de messages valides pour Chrome (lettres, chiffres, _ et @)', () => {
    expect(Object.keys(messages).filter((k) => !/^[A-Za-z0-9_@]+$/.test(k))).toEqual([]);
  });

  it('aucun caractère de contrôle dans les textes (affiché comme un carré)', () => {
    expect(Object.entries(messages).filter(([, v]) => [...v.message].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)).map(([k]) => k)).toEqual([]);
  });

  it('chaque texte utilisé existe', () => {
    const utilises = new Set();
    for (const f of sources()) {
      const code = lire(f);
      for (const m of code.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) utilises.add(m[1]);
      for (const m of code.matchAll(/data-i18n(?:-[a-z-]+)?="([A-Za-z0-9_]+)"/g)) utilises.add(m[1]);
    }
    for (const m of JSON.stringify(manifeste).matchAll(/__MSG_(\w+)__/g)) utilises.add(m[1]);
    for (const motif of MOTIFS) utilises.add(`erreur_${motif.replace(/-/g, '_')}`);
    for (const cas of ['sansCle', 'aucunFilm', 'pageInterdite']) utilises.add(`${cas}Titre`).add(`${cas}Texte`);
    expect([...utilises].filter((k) => !messages[k])).toEqual([]);
  });

  it('aucun appel réseau hors du service worker', () => {
    for (const f of sources().filter((f) => !f.includes('background'))) {
      // Seule exception : relire un fichier du paquet lui-même (textes, manifeste).
      const code = lire(f).replace(/fetch\(chrome\.runtime\.getURL\('[\w/.-]+'\)/g, '');
      expect(code, f).not.toMatch(/\bfetch\(|XMLHttpRequest/);
    }
  });
});
