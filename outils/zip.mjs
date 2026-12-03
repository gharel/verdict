// Construit dist/verdict-<version>.zip : l'extension seule, sans docs, tests ni outils,
// rangée dans un dossier « verdict/ » pour qu'un dézippage donne directement le dossier à charger.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync } from 'fflate';

const racine = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const { version } = JSON.parse(readFileSync(join(racine, 'manifest.json'), 'utf8'));
const inclus = ['manifest.json', 'LICENSE', '_locales', 'icones', 'src'];

const fichiers = {};
const ajouter = (chemin) => {
  if (statSync(chemin).isDirectory()) {
    for (const nom of readdirSync(chemin)) ajouter(join(chemin, nom));
    return;
  }
  if (chemin.endsWith('.svg') && chemin.includes(`${sep}icones${sep}`) && !chemin.endsWith('verdict.svg')) return;
  fichiers[`verdict/${relative(racine, chemin).split(sep).join('/')}`] = readFileSync(chemin);
};
for (const element of inclus) ajouter(join(racine, element));

mkdirSync(join(racine, 'dist'), { recursive: true });
const sortie = join(racine, 'dist', `verdict-${version}.zip`);
writeFileSync(sortie, zipSync(fichiers, { level: 9 }));
console.log(`${relative(racine, sortie)} : ${Object.keys(fichiers).length} fichiers`);
