# AGENTS.md : Verdict (notes des films sur la page)

Consignes pour les agents de code (Claude Code, Codex, Copilot…) et pour les humains qui travaillent sur ce dépôt. Le produit et le benchmark sont décrits dans `docs/PLAN.md`, les décisions dans `docs/adr/`, chaque fonctionnalité dans `docs/specs/`.

## Décisions à garder

- Nom Verdict ; deux clés (TMDB, OMDb) dont une seule suffit ; distribution par zip seulement ; marque neutre de shadcn ; sites à adaptateur dédié (§ 3 du plan) ; pas de suivi des épisodes (séries : note globale et notes par saison).
- L'en-tête du popup garde le logo « gh. » de retour à la page perso, à côté des options (texte traduit `projetsPerso`).

## Le produit

Une extension Manifest V3 pour Brave (et tout navigateur Chromium, ordinateur seulement) qui reconnaît les films d'une page (données structurées, adaptateurs par site, affiches et « Titre (année) ») et affiche leur note IMDb, soit dans une **liste** du popup, soit en **pastille** à côté du titre. Code couleur : rouge sous 5, orange de 5 à 6,9, jaune de 7 à 7,9, vert à 8 et plus, gris sans note ou film incertain.

## Organisation

- `src/background/` : service worker (TMDB, OMDb, AniList en requêtes groupées dans `anilist.js`, cache, quota, vérification de version).
- `src/content/` : scripts **CLASSIQUES** (IIFE, aucun import) : `detection.js` (adaptateurs, détection générique, expose `globalThis.__verdict`) et `pastilles.js`.
- `src/shared/` : logique pure.
- `_locales/fr|en/` : mêmes clés (vérifié par les tests) ; noms de messages : lettres, chiffres, `_` et `@` seulement, sinon Chrome refuse l'extension.
- `icones/verdict.svg` est la source des PNG (`npm run icones`) ; `maquette/` : maquette de référence validée ; `tests/pages/` : pages de test locales ; `site/` : page d'installation (GitHub Pages).
- Copies de `../perso/socle` : `src/styles/socle-shadcn.css`, `src/options/notes.js`, `src/options/notes.css` : ne pas les modifier ici ; toute évolution se fait là-bas, puis se recopie.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installer les outils (ESLint, Vitest) ; l'extension elle-même n'a pas de dépendance |
| `npm test` | Tests Vitest |
| `npm run lint` | ESLint |
| `npm run zip` | Zip de l'extension seule dans `dist/verdict-<version>.zip` |
| `npm run icones` | PNG des icônes depuis `icones/verdict.svg` (Playwright requis, voir `outils/icones.mjs`) |
| `npm run captures` | Captures de `site/captures/` depuis `tests/pages/vitrine.html`, notes simulées (Playwright requis) |

**Publier une version** :

1. Ajouter l'entrée en tête de `src/options/notes-version.js` (français et anglais, fenêtre « Notes de version » des options).
2. Mettre la même version dans `manifest.json` et `package.json`.
3. Remplir les notes de livraison dans la spec.
4. Pousser le tag `vX.Y.Z` : `.github/workflows/release.yml` vérifie, zippe et publie la Release (`verdict-X.Y.Z.zip` et `verdict.zip`, lien fixe de la page d'installation). Le zip contient un dossier `verdict/`.

**Piège Brave/Chrome** : une extension non empaquetée garde la version installée (service worker, textes `_locales`, autorisations du manifeste) tant qu'on ne clique pas sur « Recharger », alors que popup et options sont relus sur le disque. Popup et options comparent les deux versions (`src/shared/version.js`) et proposent de recharger.

Charger l'extension en développement : `brave://extensions`, mode développeur, « Charger l'extension non empaquetée », choisir la racine du dépôt ; après une modification, bouton « Recharger ». Pages de test : `npx serve tests/pages` (les extensions ne lisent pas `file://` sans l'autorisation « Accès aux URL de fichier »).

Mode pastilles en test automatisé : une demande d'autorisation ne se clique pas en headless ; charger une copie de l'extension dont `host_permissions` contient le site de test, et servir la page par `ctx.route`.

Test automatisé dans Chromium (Playwright) : `--load-extension` exige `ignoreDefaultArgs: ['--disable-extensions']` et `--disable-features=DisableLoadExtensionCommandLineSwitch` ; `activeTab` ne se simule pas, la détection réelle se vérifie à la main.

## Façon de travailler

1. **Une fonctionnalité = une spec courte** (`docs/specs/NNN-nom.md`, modèle dans `docs/specs/README.md`), validée par l'utilisateur, **livrée avec ses tests**.
2. **Une décision structurante** (API, permission, format de stockage, distribution) = un ADR dans `docs/adr/NNNN-titre.md`.
3. Logique pure dans `src/shared/`, effets de bord aux bords (service worker, scripts de contenu, vues).
4. **Sous-agents** seulement si l'utilisateur le demande ; leur attribuer des fichiers distincts.
5. Dire ce qui a été vérifié et ce qui ne l'a pas été.

## Règles de l'extension

- **Manifest V3**, JavaScript en modules ES **sans étape de build**, types en JSDoc. npm ne sert qu'aux outils.
- **Permissions minimales** : `storage`, `activeTab`, `scripting`, `contextMenus`, `alarms`.
- **Accès réseau** limité à `api.themoviedb.org`, `www.omdbapi.com`, `graphql.anilist.co` (animés, sans clé, ADR 0005, désactivable) et `api.github.com` (une requête par jour pour la version, ADR 0004, désactivable).
- Le mode pastille demande l'accès **site par site** (`optional_host_permissions`, au moment où l'utilisateur l'active) ; « tous les sites » seulement sur demande explicite. Toute nouvelle permission = un ADR.
- **Réseau uniquement dans le service worker**. Les scripts de contenu n'appellent aucune API et ne voient jamais les clés.
- **Clés** : saisies par l'utilisateur, gardées dans `chrome.storage.local`, jamais dans le dépôt, les journaux ni les messages d'erreur. L'extension marche avec une seule clé (ADR 0002).
- **Cache** : 7 jours par film, 1 jour pour « introuvable » (et pour un animé en cours de diffusion), requêtes identiques regroupées ; quota OMDb compté et affiché. AniList : 25 requêtes par minute au plus, demandes simultanées groupées en une requête GraphQL.
- **Animés** : type `anime` posé par l'adaptateur (Madara, reconnu aussi à sa structure) ; une fiche AniList par saison, note `averageScore` / 10 ; repli sur la recherche de série si AniList ne trouve pas.
- **Correspondance** : un film n'est retenu que si la correspondance est sûre (titre proche, année à un an près) ; sinon gris « à confirmer », jamais de note posée au hasard.
- **Sites** : un adaptateur se reconnaît par le nom du site **sans l'extension du domaine** (certains en changent souvent) ou par la structure de la page (modèle DLE, thème Madara) ; jamais de domaine complet écrit en dur dans la détection. Un adaptateur cassé retombe sur la détection générique, sans erreur visible.
- **Pages hôtes** : pastilles dans un **Shadow DOM**, aucun style global injecté, aucune modification de la mise en page ; `MutationObserver` limité et `IntersectionObserver` pour ne chercher que les films visibles. Toujours retirable proprement.
- **Aucune ressource distante** à l'exécution (police, icône, script), aucune télémétrie, aucun `eval`. Seule exception : les affiches du popup, chargées depuis leur serveur d'origine avec `referrerpolicy="no-referrer"`.
- De la page, seuls partent vers les services de notes : titre et variantes (TMDB, OMDb, AniList), année (OMDb seulement), identifiant de fiche (IMDb, TMDB, AniList) et numéro de saison (TMDB, OMDb).
- **Code couleur** : seuils par défaut 5, 7, 8, modifiables ; le chiffre est toujours écrit dans la pastille ; texte foncé sur orange et jaune, blanc sur rouge et vert, contraste 4,5:1.

## Interface

- **Socle** : règles dans `../perso/design.md` (rayons compris). **Marque neutre de shadcn** (valeurs par défaut du socle) : les seules couleurs vives sont celles des notes.
- **Pas d'emoji** : icônes SVG Lucide au trait, décoratives (`aria-hidden`).
- **Textes** : français par défaut dans `_locales/fr/messages.json`, anglais dans `_locales/en/` (tout nouveau texte dans les deux) ; titres qui nomment la chose, boutons « verbe + objet ». Typographie : apostrophe ’, guillemets « », pas de tiret cadratin.
- **Thème** : clair, sombre selon le système ; `darkreader-lock` sur les pages de l'extension et sur `site/`.
- **Accessibilité** : WCAG 2.2 AA, clavier, focus visible, `prefers-reduced-motion`.

## Vérification

- Logique pure : Vitest (correspondance des titres, couleurs, domaines, cache), tests déterministes sans réseau.
- Détection : pages de test locales (`tests/pages/`) en JSON-LD, liste « Titre (année) », grille d'affiches.
- Interface : popup et options en clair et en sombre ; `site/` à 320 px et 1280 px, sans débordement horizontal.
- Avant chaque Release : chargement dans Brave, une page de chaque adaptateur, les trois cas de clés (OMDb seule, TMDB seule, les deux).

## Git et publication

- Dépôt **public** `gharel/verdict` (licence MIT), branche `main`.
- GitHub Pages publie `site/` et `maquette/` par Actions (`.github/workflows/pages.yml`), actions épinglées par SHA.
- Une Release par tag `v*`, publiée par `release.yml` avec le zip en pièce jointe. La version de `manifest.json` suit le tag.
- **Aucun site de streaming illégal nommé ni montré**, nulle part dans le dépôt (textes, code, tests, docs) : l'extension le reconnaît à la structure de sa page (un test fixe la liste des sites nommés), les exemples sont des sites légaux ou des adresses réservées (`cineexemple.example`). Page publique et README : captures faites sur les pages de test.
- Messages de commit en français, Conventional Commits (`feat(popup): …`).
- Ne pas committer `node_modules/`, `dist/`, `.env`, clés ni réglages d'IDE. Fins de ligne LF.
- Pas de `push --force`, de `reset --hard` ni de réécriture d'historique sans demande explicite.
