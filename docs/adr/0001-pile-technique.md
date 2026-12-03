# ADR 0001 : pile technique

- Statut : accepté le 3 décembre 2026
- Contexte : `docs/PLAN.md` § 6

## Contexte

Verdict est une petite extension Chromium (Brave d'abord) distribuée en zip. Il faut qu'elle se charge telle quelle depuis le dépôt, reste lisible et testable, et respecte les règles de Manifest V3 (service worker, pas de code distant, pas d'`eval`).

## Options

| Option | Pour | Contre |
| --- | --- | --- |
| JavaScript en modules ES, sans build, types en JSDoc | Le dépôt se charge tel quel ; rien à construire pour publier | Pas de vérification de types stricte sans `tsc --checkJs` |
| TypeScript + Vite (ou WXT) | Types stricts, rechargement à chaud | Étape de build, dossier `dist/` à charger, outils à maintenir |

## Décision

**JavaScript en modules ES, sans étape de build**, types en JSDoc vérifiés par `tsc --checkJs` dans la CI si besoin. npm ne sert qu'aux outils de développement (ESLint, Vitest, script de zip). Interface en HTML et CSS du socle shadcn commun aux applis perso, sans framework.

## Conséquences

- La racine du dépôt est l'extension : « Charger l'extension non empaquetée » pointe dessus.
- Le zip de Release exclut `docs/`, `tests/`, `site/`, `maquette/` et les fichiers d'outils.
- Si l'extension grossit au point que les types manquent, un nouvel ADR pourra introduire TypeScript.
