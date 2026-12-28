# AGENTS.md : Verdict (notes des films sur la page)

Consignes pour les agents de code (Claude Code, Codex, Copilot…) et pour les humains qui travaillent sur ce dépôt. Le produit et le benchmark sont décrits dans `docs/PLAN.md`, les décisions dans `docs/adr/`, chaque fonctionnalité dans `docs/specs/`.

Les demandes explicites de l'utilisateur priment sur ce document.

## État du projet

**Versions 0.1 à 1.1 livrées les 3 et 4 décembre 2026** (specs 001 à 007) : clés, recherche TMDB et OMDb avec cache et quota, mode liste, menu contextuel ; détection générique (« Titre (année) », affiches) ; mode pastilles par site (`registerContentScripts`, autorisations facultatives), seuils et atténuation ; adaptateurs dédiés et domaines changeants ; séries avec note globale et notes par saison (pas de suivi des épisodes) ; 1.0 : page d'installation, Release automatique, avis de nouvelle version, anglais ; 1.1 : animés (adaptateur Madara, note AniList par saison, ADR 0005). Prochaine étape : à définir avec l'utilisateur. Validés : nom Verdict, deux clés (TMDB, OMDb) dont une seule suffit, distribution par zip seulement, marque neutre de shadcn, films d'abord et séries en 0.5, sites à adaptateur dédié (§ 3 du plan).

**Version 1.2.0 publiée le 23 décembre 2026** (spec 008) : logo « gh. » de retour à la page perso dans l'en-tête du popup, à côté des options (texte traduit `projetsPerso`) ; modèle DLE et thème Madara reconnus à la structure de la page, plus aucun nom de site de streaming illégal dans le dépôt.

**Version 1.3.0 publiée le 24 décembre 2026** (spec 009) : retours d’usage (titre cherché jamais filtré, pastille « ? » mise à jour après le choix, titres non reconnus, débordements, clavier, options ouvertes à l’installation) et notes de version dans les options.

**Version 1.3.1 publiée le 27 décembre 2026** : messages de liste vide selon l’onglet, cache compté en « résultats », « fenêtre de Verdict » au lieu de « popup », page « introuvable » du site (`site/404.html`).

## Le produit

Une extension Manifest V3 pour Brave (et tout navigateur Chromium, ordinateur seulement) qui reconnaît les films d'une page (données structurées, adaptateurs par site, affiches et « Titre (année) ») et affiche leur note IMDb, soit dans une **liste** du popup, soit en **pastille** à côté du titre. Code couleur : rouge sous 5, orange de 5 à 6,9, jaune de 7 à 7,9, vert à 8 et plus, gris sans note ou film incertain.

## Organisation

```
manifest.json
src/background/      Service worker : appels TMDB, OMDb et AniList (anilist.js, requêtes groupées), cache, quota, vérification de version
src/content/         Scripts CLASSIQUES (IIFE, aucun import) : detection.js (adaptateurs, détection générique, expose globalThis.__verdict) et pastilles.js (mode pastilles)
src/popup/           Mode liste
src/options/         Clés, mode par défaut, seuils, sites autorisés
src/shared/          Logique pure : couleurs, correspondance des titres, reconnaissance des domaines, messages
src/styles/          socle-shadcn.css (copie du maître perso), polices Inter
_locales/fr|en/      Textes de l'extension (fr par défaut, en pour un navigateur en anglais ; mêmes clés, vérifié par les tests) (noms de messages : lettres, chiffres, _ et @ seulement, sinon Chrome refuse l'extension)
icones/              verdict.svg (source) et PNG 16 à 128 produits par npm run icones
tests/               Vitest (logique pure) et pages de test locales (tests/pages/)
site/                Page d'installation publiée sur GitHub Pages
maquette/            Maquette de référence validée (notes d'exemple)
docs/                PLAN.md, adr/, specs/, captures/ (captures de la maquette)
```

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installer les outils (ESLint, Vitest) ; l'extension elle-même n'a pas de dépendance |
| `npm test` | Tests Vitest |
| `npm run lint` | ESLint |
| `npm run zip` | Zip de l'extension seule dans `dist/verdict-<version>.zip` |
| `npm run icones` | PNG des icônes depuis `icones/verdict.svg` (Playwright requis, voir `outils/icones.mjs`) |
| `npm run captures` | Captures de `site/captures/` depuis `tests/pages/vitrine.html`, notes simulées (Playwright requis) |

**Publier une version** : entrée ajoutée en tête de `src/options/notes-version.js` (français et anglais, fenêtre « Notes de version » des options ; `notes.js` et `notes.css` sont des copies de `perso/socle`, à ne pas modifier), version identique dans `manifest.json` et `package.json`, notes de livraison remplies dans la spec, puis tag `vX.Y.Z` poussé : `.github/workflows/release.yml` vérifie, zippe et publie la Release (`verdict-X.Y.Z.zip` et `verdict.zip`, lien fixe de la page d'installation). Le zip contient un dossier `verdict/`.

**Piège Brave/Chrome** : une extension non empaquetée garde la version installée (service worker, textes `_locales`, autorisations du manifeste) tant qu'on ne clique pas sur « Recharger », alors que popup et options sont relus sur le disque. Popup et options comparent les deux versions (`src/shared/version.js`) et proposent de recharger.

Charger l'extension en développement : `brave://extensions`, mode développeur, « Charger l'extension non empaquetée », choisir la racine du dépôt ; après une modification, bouton « Recharger ». Pages de test : `npx serve tests/pages` (les extensions ne lisent pas `file://` sans l'autorisation « Accès aux URL de fichier »).

Mode pastilles en test automatisé : une demande d'autorisation ne se clique pas en headless ; charger une copie de l'extension dont `host_permissions` contient le site de test, et servir la page par `ctx.route`.

Test automatisé dans Chromium (Playwright) : `--load-extension` exige `ignoreDefaultArgs: ['--disable-extensions']` et `--disable-features=DisableLoadExtensionCommandLineSwitch` ; `activeTab` ne se simule pas, la détection réelle se vérifie à la main.

## Façon de travailler

1. **Contexte utile selon la tâche** : `docs/PLAN.md`, la spec concernée et les fichiers touchés.
2. **Une fonctionnalité = une spec courte** (`docs/specs/NNN-nom.md`, modèle dans `docs/specs/README.md`), validée par l'utilisateur, **livrée avec ses tests**.
3. **Une décision structurante** (API, permission, format de stockage, distribution) = un ADR dans `docs/adr/NNNN-titre.md`.
4. **Petits changements ciblés**, un sujet par commit. Logique pure dans `src/shared/`, effets de bord aux bords (service worker, scripts de contenu, vues).
5. **Sous-agents** seulement si l'utilisateur le demande ; leur attribuer des fichiers distincts.
6. **Ce fichier est la mémoire partagée du projet** : le mettre à jour quand une règle ou une commande change, en restant court.
7. **Rendre compte honnêtement** : ce qui a changé, ce qui a été vérifié, ce qui ne l'a pas été.

## Règles de l'extension

- **Manifest V3**, JavaScript en modules ES **sans étape de build**, types en JSDoc. npm ne sert qu'aux outils.
- **Permissions minimales** : `storage`, `activeTab`, `scripting`, `contextMenus`, `alarms`. Accès réseau limité à `api.themoviedb.org`, `www.omdbapi.com`, `graphql.anilist.co` (animés, sans clé, ADR 0005, désactivable) et `api.github.com` (une requête par jour pour la version, ADR 0004, désactivable). Le mode pastille demande l'accès **site par site** (`optional_host_permissions`, au moment où l'utilisateur l'active) ; « tous les sites » seulement sur demande explicite. Toute nouvelle permission = un ADR.
- **Réseau uniquement dans le service worker**. Les scripts de contenu n'appellent aucune API et ne voient jamais les clés.
- **Clés** : saisies par l'utilisateur, gardées dans `chrome.storage.local`, jamais dans le dépôt, les journaux ni les messages d'erreur. L'extension marche avec une seule clé (ADR 0002).
- **Cache** : 7 jours par film, 1 jour pour « introuvable » (et pour un animé en cours de diffusion), requêtes identiques regroupées ; quota OMDb compté et affiché. AniList : 25 requêtes par minute au plus, demandes simultanées groupées en une requête GraphQL.
- **Animés** : type `anime` posé par l'adaptateur (Madara, reconnu aussi à sa structure) ; une fiche AniList par saison, note `averageScore` / 10 ; repli sur la recherche de série si AniList ne trouve pas.
- **Correspondance** : un film n'est retenu que si la correspondance est sûre (titre proche, année à un an près) ; sinon gris « à confirmer », jamais de note posée au hasard.
- **Sites** : un adaptateur se reconnaît par le nom du site **sans l'extension du domaine** (certains en changent souvent) ou par la structure de la page (modèle DLE, thème Madara) ; jamais de domaine complet écrit en dur dans la détection. Un adaptateur cassé retombe sur la détection générique, sans erreur visible.
- **Pages hôtes** : pastilles dans un **Shadow DOM**, aucun style global injecté, aucune modification de la mise en page ; `MutationObserver` limité et `IntersectionObserver` pour ne chercher que les films visibles. Toujours retirable proprement.
- **Aucune ressource distante** à l'exécution (police, icône, script), aucune télémétrie, aucun `eval`. Seule exception : les affiches du popup, chargées depuis leur serveur d'origine avec `referrerpolicy="no-referrer"`. De la page, seuls partent vers les services de notes : titre et variantes (TMDB, OMDb, AniList), année (OMDb seulement), identifiant de fiche (IMDb, TMDB, AniList) et numéro de saison (TMDB, OMDb).
- **Code couleur** : seuils par défaut 5, 7, 8, modifiables ; le chiffre est toujours écrit dans la pastille ; texte foncé sur orange et jaune, blanc sur rouge et vert, contraste 4,5:1.

## Interface

- **Socle commun des applis perso** : `src/styles/socle-shadcn.css` est une copie du maître `perso/socle/socle-shadcn.css`, à ne pas modifier ici. Inter embarquée, contrôles de 36 px, rayons 8 / 14 / 12 px, onglets shadcn pour les choix exclusifs, libellés en casse de phrase. **Marque neutre de shadcn** (valeurs par défaut du socle) : les seules couleurs vives sont celles des notes.
- **Pilules** : rayon égal à la moitié de la hauteur (12 px pour la pastille de 24 px), jamais 999px.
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
