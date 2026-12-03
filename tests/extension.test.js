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
  it('Manifest V3, permissions limitées (specs 001, 006 et 007)', () => {
    expect(manifeste.manifest_version).toBe(3);
    expect(manifeste.permissions.sort()).toEqual(['activeTab', 'alarms', 'contextMenus', 'scripting', 'storage']);
    expect(manifeste.host_permissions.sort()).toEqual(['https://api.github.com/*', 'https://api.themoviedb.org/*', 'https://graphql.anilist.co/*', 'https://www.omdbapi.com/*']);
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
      const code = lire(f).replace(/fetch\(chrome\.runtime\.getURL\(('[\w/.-]+'|`_locales\/\$\{langue\(\)\}\/messages\.json`)\)/g, '');
      expect(code, f).not.toMatch(/\bfetch\(|XMLHttpRequest/);
    }
  });
});

describe('anglais (spec 006)', () => {
  const anglais = JSON.parse(lire('_locales/en/messages.json'));
  const params = (m) => [...(m.message.match(/\$[A-Za-z0-9_@]+\$/g) ?? [])].sort().join(',');

  it('mêmes clés et mêmes paramètres qu’en français', () => {
    expect(Object.keys(anglais).sort()).toEqual(Object.keys(messages).sort());
    for (const [cle, m] of Object.entries(messages)) {
      expect(params(anglais[cle]), cle).toBe(params(m));
      expect(JSON.stringify(anglais[cle].placeholders ?? {}), cle).toBe(JSON.stringify(m.placeholders ?? {}));
    }
  });

  it('aucun caractère de contrôle ni texte resté en français', () => {
    const controle = (s) => [...s].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
    expect(Object.entries(anglais).filter(([, v]) => controle(v.message)).map(([k]) => k)).toEqual([]);
    const francais = /\b(les|des|une|pour|avec|sur la|à|é)\b|[éèàçù]/i;
    expect(Object.entries(anglais).filter(([k, v]) => k !== 'cleTmdbAide' && francais.test(v.message)).map(([k]) => k)).toEqual([]);
  });

  it('langue « en » ou « fr » déclarée par chaque catalogue', () => {
    expect(messages.langue.message).toBe('fr');
    expect(anglais.langue.message).toBe('en');
  });
});
