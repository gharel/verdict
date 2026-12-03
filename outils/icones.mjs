// Produit icones/verdict-{16,32,48,128}.png à partir de icones/verdict.svg.
// Nécessite Playwright (Chromium) : `npx playwright install chromium` puis `npm i -D playwright`,
// ou le chemin d'une installation existante dans VERDICT_PLAYWRIGHT.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const racine = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const require = createRequire(join(racine, 'package.json'));
const { chromium } = require(process.env.VERDICT_PLAYWRIGHT ?? 'playwright');

const svg = readFileSync(join(racine, 'icones', 'verdict.svg'), 'utf8');
const navigateur = await chromium.launch();
for (const taille of [16, 32, 48, 128]) {
  const page = await navigateur.newPage({ viewport: { width: taille, height: taille } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${taille}px;height:${taille}px}</style>${svg}`);
  await page.screenshot({ path: join(racine, 'icones', `verdict-${taille}.png`), omitBackground: true });
  await page.close();
}
await navigateur.close();
console.log('icones/verdict-{16,32,48,128}.png');
