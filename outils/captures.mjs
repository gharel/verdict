// Captures de la page d'installation et du README (spec 006), depuis tests/pages/vitrine.html.
// Notes simulées (aucune vraie clé, aucun appel réseau) ; aucun site réel n'apparaît.
// Nécessite Playwright, comme outils/icones.mjs (VERDICT_PLAYWRIGHT = chemin d'une installation existante).
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const racine = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const require = createRequire(join(racine, 'package.json'));
const { chromium } = require(process.env.VERDICT_PLAYWRIGHT ?? 'playwright');
const sortie = join(racine, 'site', 'captures');
mkdirSync(sortie, { recursive: true });

const HOTE = 'https://cine-club.exemple';
const FILMS = {
  'Le Parrain': ['1972', 'tt0068646', '9.2', '2,100,000'],
  Inception: ['2010', 'tt1375666', '8.8', '2,600,000'],
  Intouchables: ['2011', 'tt1675434', '8.5', '940,000'],
  'La Haine': ['1995', 'tt0113247', '8.1', '200,000'],
  'Le Dîner de cons': ['1998', 'tt0119038', '7.6', '50,000'],
  'Les Visiteurs': ['1993', 'tt0108500', '7.0', '50,000'],
  Taxi: ['1998', 'tt0152930', '6.1', '75,000'],
  'Les Profs': ['2013', 'tt2551492', '4.4', '6,000'],
};
const parId = Object.fromEntries(Object.entries(FILMS).map(([titre, [annee, id, note, votes]]) => [id, { titre, annee, note, votes }]));

// Copie de l'extension avec l'accès au site de démonstration (pas de fenêtre d'autorisation en automatique).
const copie = mkdtempSync(join(tmpdir(), 'verdict-captures-'));
for (const e of ['manifest.json', '_locales', 'icones', 'src']) cpSync(join(racine, e), join(copie, e), { recursive: true });
const manifeste = JSON.parse(readFileSync(join(copie, 'manifest.json'), 'utf8'));
manifeste.host_permissions.push(`${HOTE}/*`);
writeFileSync(join(copie, 'manifest.json'), JSON.stringify(manifeste));

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'verdict-profil-')), {
  channel: 'chromium', // le headless « shell » ne charge pas les extensions
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--disable-features=DisableLoadExtensionCommandLineSwitch', `--disable-extensions-except=${copie}`, `--load-extension=${copie}`],
});
try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];

  await ctx.route(/omdbapi\.com|api\.github\.com/, (route) => {
    const u = new URL(route.request().url());
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.hostname === 'api.github.com') return json({ message: 'Not Found' });
    const s = u.searchParams.get('s');
    const i = u.searchParams.get('i');
    if (s && FILMS[s]) return json({ Response: 'True', Search: [{ Title: s, Year: FILMS[s][0], imdbID: FILMS[s][1], Type: 'movie', Poster: 'N/A' }] });
    if (i === 'tt0111161') return json({ Response: 'True', Title: 'Test', imdbID: i });
    if (i && parId[i]) {
      const f = parId[i];
      return json({ Response: 'True', Type: 'movie', Title: f.titre, Year: f.annee, imdbID: i, imdbRating: f.note, imdbVotes: f.votes, Poster: 'N/A', Ratings: [] });
    }
    return json({ Response: 'False', Error: 'Movie not found!' });
  });
  const page = readFileSync(join(racine, 'tests', 'pages', 'vitrine.html'), 'utf8');
  await ctx.route(`${HOTE}/**`, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: page }));
  await sw.evaluate(() => chrome.storage.local.set({ cles: { omdb: 'demo0000' }, verifierMaj: false }));

  const site = await ctx.newPage();
  await site.setViewportSize({ width: 820, height: 756 });
  await site.goto(`${HOTE}/`);
  const tabId = await sw.evaluate(async (hote) => (await chrome.tabs.query({ url: `${hote}/*` }))[0].id, HOTE);

  // Popup ouvert comme une page, l'onglet actif remplacé par le site de démonstration.
  const popup = await ctx.newPage();
  await popup.addInitScript(
    ([tab, hote]) => {
      const t = setInterval(() => {
        if (globalThis.chrome?.tabs) {
          clearInterval(t);
          chrome.tabs.query = async () => [{ id: tab, url: `${hote}/` }];
        }
      }, 0);
    },
    [tabId, HOTE],
  );
  await popup.setViewportSize({ width: 380, height: 600 });
  await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
  await popup.waitForTimeout(2500);
  for (const theme of ['light', 'dark']) {
    await popup.emulateMedia({ colorScheme: theme });
    await popup.waitForTimeout(300);
    await popup.screenshot({ path: join(sortie, `liste-${theme === 'light' ? 'clair' : 'sombre'}.png`) });
  }

  await popup.emulateMedia({ colorScheme: 'light' });
  await popup.locator('[data-mode="pastilles"]').click();
  await popup.waitForTimeout(2500);
  await site.bringToFront();
  await site.locator('[data-verdict]').nth(1).hover();
  await site.waitForTimeout(400);
  await site.screenshot({ path: join(sortie, 'pastilles.png') });

  const options = await ctx.newPage();
  await options.setViewportSize({ width: 860, height: 900 });
  await options.goto(`chrome-extension://${id}/src/options/options.html`);
  await options.waitForTimeout(800);
  await options.screenshot({ path: join(sortie, 'options.png') });
  console.log('site/captures/{liste-clair,liste-sombre,pastilles,options}.png');
} finally {
  await ctx.close();
  rmSync(copie, { recursive: true, force: true });
}
