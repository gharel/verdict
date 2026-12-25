# Verdict : plan

Extension pour Brave (et tout navigateur Chromium) qui affiche la note IMDb des films présents sur la page ouverte.

État : plan et maquette validés le 3 décembre 2026 ; versions 0.1 à 0.5 livrées le même jour (specs 001 à 005). Dépôt `gharel/verdict`.

Mis à jour le 26 décembre 2026 : depuis, 1.0 (page d'installation, Release automatique, anglais), 1.1 (animés, note AniList, spec 007), 1.2 (sites reconnus à leur structure, spec 008) et 1.3 (retours d'usage, notes de version, spec 009) sont livrées.

## 1. Benchmark

| Extension | Ce qu'elle fait bien | Ce qui manque |
|---|---|---|
| IMDb Ratings on Netflix, Rateflix, zRate | Note IMDb (parfois Rotten Tomatoes, Metacritic) sur les vignettes Netflix | Un seul site ; casse à chaque refonte de Netflix |
| ShowScore Buddy, IMDb Ratings for Streaming Platforms | Plusieurs plateformes (Netflix, Prime Video, Disney+) | Liste de sites figée, rien ailleurs |
| FlixMonkey | Grise les titres sous un seuil de note choisi | Netflix seulement |
| Scripts Tampermonkey | Marchent partout | À écrire soi-même, pas d'interface |

Aucune extension trouvée ne marche **sur n'importe quel site** (Allociné, SensCritique, un article de blog, une liste « films de la semaine »…). C'est la place de Verdict : détection générique, et des adaptateurs pour les grandes plateformes en bonus.

Idées reprises : seuil qui atténue les films mal notés (FlixMonkey), note Rotten Tomatoes et Metacritic en complément (Rateflix).

## 2. Sources des notes

IMDb n'a pas d'API publique gratuite. Le plan :

1. **TMDB** (gratuit, clé personnelle) : retrouve le film à partir d'un **titre français** (« Le Parrain » → The Godfather, 1972) et donne son identifiant IMDb. Il fournit aussi sa propre note, qui sert de secours.
2. **OMDb** (gratuit, 1 000 requêtes par jour, clé personnelle) : à partir de l'identifiant IMDb, donne la **note IMDb**, Rotten Tomatoes et Metacritic.

OMDb seul cherche mal les titres français, d'où TMDB en premier. Chaque utilisateur saisit ses clés dans les options (gratuites, deux minutes) : aucune clé dans le dépôt public, et le quota n'est pas partagé.

**Doit marcher avec une seule clé** (décision du 3 décembre 2026) :

- OMDb seule : recherche directe par titre et année, note IMDb. Rate plus souvent les titres français.
- TMDB seule : bons titres français, mais note TMDB au lieu d'IMDb, signalée comme telle (« TMDB 7,4 »).
- Les deux : le meilleur des deux. Les options disent ce que chaque clé apporte.

## 3. Détection des films

Par ordre de fiabilité :

1. **Données structurées** : JSON-LD `schema.org/Movie` (Allociné, IMDb, Letterboxd, SensCritique), Open Graph `video.movie`. Titre et année exacts.
2. **Adaptateurs par site** : Netflix, Allociné, Prime Video, Disney+, SensCritique, Canal+, Letterboxd, et les sites au modèle DLE, reconnus à leur structure. Chacun sait où sont titre et vignette.

   **Domaines qui changent** (certains sites changent souvent d'extension : `.co`, `.cc`, `.org`…) : un adaptateur se reconnaît par le **nom du site sans l'extension** ou par la structure de la page, jamais par un domaine complet écrit en dur. Les permissions Chrome ne savent pas exprimer « n'importe quelle extension » : au premier passage sur un nouveau domaine, le popup propose « Activer les pastilles sur ce domaine » en un clic, et l'ancien domaine est retiré de la liste. Option pour qui ne veut plus y penser : « Pastilles sur tous les sites » (une seule permission, plus large, demandée explicitement).
3. **Heuristique générique** :
   - **affiches** : images au format portrait 2:3, dont on lit le texte alternatif (`alt`, `title`, `aria-label`) ;
   - **titres** : titres et liens suivis d'une année entre parenthèses, « Titre (1994) ».

Pas de reconnaissance d'image : lire une affiche sans texte demanderait un modèle de vision, lourd et peu fiable. L'affiche est donc reconnue par son texte alternatif.

**Films d'abord, séries ensuite** : la détection et la recherche traitent les deux types (`schema.org/TVSeries`, recherche TMDB « multi »), mais les réglages et les tests visent les films jusqu'à la 0.4 ; les séries sont activées en 0.5.

Une recherche ne retient un film que si la correspondance est sûre (titre proche, année égale à un an près). Dans le doute, le film apparaît en gris « à confirmer » dans la liste, sans pastille sur la page.

## 4. Les deux modes

**Mode liste (popup)** : clic sur l'icône → liste des films reconnus, triée par note, avec affiche miniature, titre, année, pastille colorée, notes RT et Metacritic. Clic sur un film → sa fiche IMDb. Filtre « note mini ». Bouton « Repérer sur la page » qui fait défiler jusqu'au film.

**Mode pastille (sur la page)** : une pastille colorée « 7,8 » collée au titre ou au coin de l'affiche. Survol : détail (IMDb, RT, Metacritic, nombre de votes). Option : atténuer les films sous le seuil.

Le mode se choisit dans le popup, **par site** (pastille sur Netflix, liste ailleurs), avec un choix par défaut dans les options. Raccourci clavier `Alt+Shift+V` pour ouvrir la liste.

## 5. Code couleur

Ta proposition laissait des trous (5 à 6, 8 pile). Proposition continue :

| Note | Couleur |
|---|---|
| moins de 5 | rouge |
| 5 à 6,9 | orange |
| 7 à 7,9 | jaune |
| 8 et plus | vert |
| pas de note ou film incertain | gris |

Le chiffre est toujours écrit dans la pastille : la couleur ne porte jamais seule l'information (daltonisme). Texte foncé sur jaune et orange, blanc sur rouge et vert, contraste 4,5:1 au moins. Seuils modifiables dans les options.

## 6. Architecture (Manifest V3)

```
verdict/
  manifest.json
  src/
    background/       service worker : appels TMDB, OMDb et AniList, cache, quota, nouvelle version
    content/          détection, pastilles (Shadow DOM), adaptateurs par site
    popup/            mode liste
    options/          clés, mode par défaut, seuils, sites
    shared/           couleurs, correspondance des titres, messages
    styles/           socle shadcn, Inter embarquée
  _locales/fr, en     textes traduits (fr par défaut)
  tests/              Vitest sur la logique pure
  site/               page d'installation (GitHub Pages)
  docs/               PLAN, adr/, specs/
```

Choix et bonnes pratiques :

- **JavaScript sans étape de build**, modules ES, types en JSDoc : le dossier `src` se charge tel quel dans Brave. npm sert seulement aux outils (ESLint, Vitest, script de zip).
- **Permissions minimales** : `storage`, `activeTab`, `scripting`, `contextMenus`, `alarms`. Le mode liste marche partout **sans** permission large (le script n'est injecté qu'au clic). Le mode pastille demande l'accès **site par site**, au moment où on l'active (`optional_host_permissions`). Accès réseau limité à `api.themoviedb.org`, `www.omdbapi.com`, `graphql.anilist.co` (ADR 0005) et `api.github.com` (ADR 0004).
- **Tous les appels réseau dans le service worker**, jamais depuis la page visitée : les clés ne fuient pas vers le site.
- **Cache** dans `chrome.storage.local` : 7 jours par film, 1 jour pour « introuvable », requêtes identiques regroupées. Compteur du quota OMDb dans les options.
- **Pastilles dans un Shadow DOM** : le style du site ne les déforme pas, et elles ne cassent pas le site. `MutationObserver` pour les pages qui chargent au défilement, `IntersectionObserver` pour n'interroger que les films visibles.
- **Aucune ressource distante** à l'exécution pour le code, les polices et les icônes, aucune télémétrie. Seule exception : les **affiches** du popup, chargées en HTTPS depuis leur serveur d'origine (celui que la page visitée utilise, `image.tmdb.org`, ou l'adresse donnée par OMDb ou AniList), sans adresse de provenance (`referrerpolicy="no-referrer"`). Ces serveurs voient donc une demande d'image venant du navigateur.
- **Données envoyées** aux services de notes : le titre et ses variantes (TMDB, OMDb, AniList), l'année (OMDb seulement), l'identifiant de la fiche quand il est connu (IMDb, TMDB, AniList) et le numéro de saison (TMDB, OMDb). La section « Confidentialité » de la page d'installation et les options le disent.
- **Interface** : socle shadcn de `perso/socle`, Inter, **marque neutre de shadcn** (noir en clair, blanc cassé en sombre) : les seules couleurs vives sont celles des notes.
- **Qualité** : ESLint, Vitest (correspondance des titres, couleurs, cache), pages de test locales (JSON-LD, liste générique, grille d'affiches).

## 7. Distribution et page d'installation

- Dépôt `gharel/verdict`, page **gharel.github.io/verdict** : à quoi sert l'extension, capture, bouton « Télécharger », installation en 4 étapes (dézipper, `brave://extensions`, activer le mode développeur, « Charger l'extension non empaquetée »), où prendre les clés TMDB et OMDb, confidentialité.
- GitHub Actions : à chaque tag `v*`, le zip est construit et attaché à une Release ; la page pointe vers la dernière.
- **Zip seulement** (décision du 3 décembre 2026) : pas de Chrome Web Store. Conséquence : pas de mise à jour automatique ; l'extension compare sa version à la dernière Release (une requête par jour vers l'API GitHub) et le signale dans les options.

Brave sur iPhone n'accepte pas les extensions : Verdict est pour l'ordinateur seulement.

## 8. Étapes

| Version | Contenu |
|---|---|
| 0.1 | Squelette MV3, options (clés), service worker TMDB + OMDb + cache, détection JSON-LD, mode liste |
| 0.2 | Heuristique générique (affiches, « Titre (année) »), seuil, « repérer sur la page » |
| 0.3 | Mode pastille, permissions par site, Shadow DOM, chargement au défilement |
| 0.4 | Adaptateurs dédiés (§ 3), reconnaissance des domaines changeants |
| 0.5 | Séries (spec 005) |
| 1.0 | Page d'installation, Release automatique, avis de nouvelle version, anglais, icônes, captures (spec 006, livrée le 3 décembre 2026) |
| 1.1 | Animés : adaptateur Madara, note AniList par saison (spec 007, livrée le 4 décembre 2026) |
| 1.2 | Sites reconnus à leur structure, logo « gh. » du popup (spec 008, livrée le 23 décembre 2026) |
| 1.3 | Retours d'usage et notes de version (spec 009, livrée le 24 décembre 2026) |

## 9. Décisions et question ouverte

Réponses du 3 décembre 2026 : deux clés mais une seule suffit ; zip seulement ; marque neutre de shadcn ; films d'abord, séries ensuite.

Sites à adaptateur dédié, dans l'ordre (validé le 3 décembre 2026) : Netflix, Allociné, Prime Video, Disney+, SensCritique, Canal+, Letterboxd, sites au modèle DLE. Tous les autres sites passent par la détection générique.
