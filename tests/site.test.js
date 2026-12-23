// Les pages publiées (site/ et maquette/) : la politique de sécurité autorise exactement ce qui est écrit dans la page.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const regle = (page, nom) => {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)?.[1] ?? '';
  return csp.split('; ').find((r) => r.startsWith(`${nom} `))?.slice(nom.length + 1).split(' ').sort() ?? [];
};
const empreintes = (page, balise) =>
  [...page.matchAll(new RegExp(`<${balise}>([\\s\\S]*?)</${balise}>`, 'g'))].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);

describe.each(['site/index.html', 'maquette/index.html'])('politique de sécurité de %s', (chemin) => {
  const page = lire(chemin);

  it('ne laisse rien venir d’ailleurs', () => {
    expect(regle(page, 'default-src')).toEqual(["'self'"]);
    expect(regle(page, 'object-src')).toEqual(["'none'"]);
    expect(regle(page, 'base-uri')).toEqual(["'self'"]);
  });

  it('n’autorise que les scripts de la page', () => {
    const scripts = empreintes(page, 'script');
    expect(regle(page, 'script-src')).toEqual(scripts.length ? scripts.sort() : ["'none'"]);
  });
});

it('la page d’installation n’autorise que ses propres feuilles de style', () => {
  const page = lire('site/index.html');
  expect(regle(page, 'style-src')).toEqual(["'self'", ...empreintes(page, 'style')].sort());
  expect(page).not.toMatch(/ style="/);
});
