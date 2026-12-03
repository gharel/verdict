// Notes de Release : section « Notes de livraison » de la spec de la version (docs/specs/NNN-version-X-Y.md).
// Usage : node outils/notes-release.mjs 1.0.0 > notes.md ; rien n'est écrit si la spec est introuvable.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const version = (process.argv[2] ?? '').replace(/^v/, '');
const [majeure, mineure] = version.split('.');
const dossier = join(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'docs', 'specs');
const spec = readdirSync(dossier).find((f) => f.endsWith(`-version-${majeure}-${mineure}.md`));
if (spec) {
  const texte = readFileSync(join(dossier, spec), 'utf8');
  const section = texte.split(/^## Notes de livraison\s*$/m)[1]?.split(/^## /m)[0]?.trim();
  if (section && section !== '(à remplir)') {
    process.stdout.write(`${section}\n\nSpec : docs/specs/${spec}\n\nInstallation : https://gharel.github.io/verdict/\n`);
  }
}
