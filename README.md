# Verdict

Extension pour Brave (et tout navigateur Chromium, sur ordinateur) qui affiche la note IMDb des films et des séries présents sur la page : dans une liste du popup, ou en pastille colorée à côté de chaque titre.

![Pastilles colorées sous les titres d’une grille d’affiches](site/captures/pastilles.png)

| Note | Couleur |
| --- | --- |
| moins de 5 | rouge |
| 5 à 6,9 | orange |
| 7 à 7,9 | jaune |
| 8 et plus | vert |
| à confirmer, sans note | gris |

## Installer

Page d’installation : **https://gharel.github.io/verdict/**

1. Télécharger [`verdict.zip`](https://github.com/gharel/verdict/releases/latest/download/verdict.zip) et le dézipper : on obtient un dossier `verdict`.
2. Ouvrir `brave://extensions` et activer le **mode développeur**.
3. **Charger l’extension non empaquetée** et choisir le dossier `verdict`.
4. Dans les options, coller une clé gratuite [OMDb](https://www.omdbapi.com/apikey.aspx) ou [TMDB](https://www.themoviedb.org/settings/api) (une seule suffit ; les deux pour les titres traduits et la note IMDb).

Mise à jour : Verdict signale une nouvelle version dans ses options ; remplacer le contenu du dossier par le nouveau zip, puis ⟳ dans `brave://extensions`.

## Utiliser

- **Liste** : icône de Verdict ou `Alt+Maj+V`, sur n’importe quelle page. Filtres par note et par type (films, séries), notes par saison pour les séries.
- **Pastilles** : onglet « Pastilles sur la page » du popup, puis accepter l’accès au site ; les sites autorisés se gèrent dans les options.
- **Un titre manque** : le sélectionner, clic droit, « Chercher la note ».

Les animés (sites au thème WordPress Madara, ou titres reconnus comme animation japonaise) ont la note [AniList](https://anilist.co) de la saison affichée, sans clé ; désactivable dans les options.

Interface en français, ou en anglais si le navigateur est en anglais.

## Développement

`npm ci`, puis `npm test`, `npm run lint`, `npm run zip`. Captures : `npm run captures` ; icônes : `npm run icones` (Playwright requis). Une Release est publiée par GitHub Actions à chaque tag `v*` égal à la version du manifeste. Règles dans [`AGENTS.md`](AGENTS.md), plan dans [`docs/PLAN.md`](docs/PLAN.md), specs dans [`docs/specs/`](docs/specs/).

Les notes viennent de [OMDb](https://www.omdbapi.com) et de [TMDB](https://www.themoviedb.org), avec vos propres clés gratuites, et de l’API publique d’[AniList](https://anilist.co) pour les animés. Aucune télémétrie. De la page, seuls partent vers ces services le titre (et ses variantes), l’année (vers OMDb seulement), l’identifiant de la fiche (IMDb, TMDB ou AniList) quand il est connu et le numéro de saison. Le popup charge aussi les affiches depuis leur serveur d’origine (site visité, TMDB, OMDb ou AniList), sans adresse de provenance. Une requête par jour vers GitHub vérifie la dernière version (désactivable).

Verdict n’est affilié ni à IMDb, ni à OMDb, ni à TMDB, ni à AniList ; les notes IMDb proviennent de l’API OMDb. Ce produit utilise l’API TMDB mais n’est ni approuvé ni certifié par TMDB.

Licence MIT.

## Technologies

- Langages : JavaScript
- Interface : HTML et CSS, sans framework
- Données et services : OMDb, TMDB, AniList
- Autres : Extension Chrome (Manifest V3)
- Outils : Vitest, ESLint
