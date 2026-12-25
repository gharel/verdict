# 001 : version 0.1, squelette, clés, recherche et mode liste

- Statut : livrée (3 décembre 2026)
- Lot : 0.1 (docs/PLAN.md § 8)

## Contexte

Première version utilisable : charger Verdict dans Brave, saisir une clé, ouvrir une fiche de film (Allociné, IMDb, Letterboxd, SensCritique) et voir sa note dans le popup. Elle pose les fondations que les versions suivantes réutilisent : service worker, cache, correspondance des titres, code couleur, styles du socle. Décisions de référence : ADR 0001 (JavaScript sans build), 0002 (sources), 0003 (permissions).

## Critères d'acceptation

### Extension et outils

- [ ] `manifest.json` en Manifest V3, version `0.1.0`, `default_locale: "fr"`, textes dans `_locales/fr/messages.json`. Permissions : `storage`, `activeTab`, `scripting`, `contextMenus` ; `host_permissions` limitées à `https://api.themoviedb.org/*` et `https://www.omdbapi.com/*`. Aucune autre permission.
- [ ] Icônes 16, 32, 48 et 128 px : tuile noire, « V » blanc au trait (comme la maquette), tirées d'un seul SVG source (`icones/verdict.svg`).
- [ ] La racine du dépôt se charge dans `brave://extensions` (« Charger l'extension non empaquetée ») sans erreur ni avertissement.
- [x] `npm test` (Vitest), `npm run lint` (ESLint, règles recommandées) et `npm run zip` (zip de l'extension seule dans `dist/verdict-0.1.0.zip`, sans `docs/`, `tests/`, `site/`, `maquette/`, `node_modules/`) passent.

### Options

- [x] Page d'options ouverte depuis le popup et depuis `brave://extensions` ; même style que la maquette (socle shadcn, Inter embarquée, clair et sombre).
- [x] Champs « Clé OMDb » et « Clé TMDB », masqués, enregistrés dès qu'ils changent dans `chrome.storage.local`. La clé TMDB accepte la clé d'API (v3, 32 caractères) ou le jeton d'accès en lecture (v4, envoyé en `Authorization: Bearer`), reconnus automatiquement.
- [x] Bouton « Tester » par clé : une requête réelle, puis « Valide » ou un message qui dit quoi faire (« Clé refusée par OMDb : vérifiez qu'elle est activée par le lien reçu par e-mail. »). Liens « Obtenir une clé » vers les pages d'inscription.
- [x] Compteur « OMDb : N / 1 000 aujourd'hui » (remis à zéro à minuit UTC) et bouton « Vider le cache » avec le nombre de films gardés.

### Recherche des notes (service worker)

- [x] Message `chercher` reçu des autres parties : `{ titre, annee?, titreOriginal?, imdbId? }` ; réponse `{ etat: 'trouve' | 'incertain' | 'introuvable' | 'erreur', film? }`, où `film` porte titre, année, identifiant IMDb, note, source de la note (`imdb` ou `tmdb`), votes, Rotten Tomatoes et Metacritic s'ils existent, lien de la fiche.
- [x] Les deux clés : identifiant IMDb fourni par la page, sinon recherche TMDB en `fr-FR` (titre, année), puis note OMDb par identifiant IMDb.
- [x] OMDb seule : recherche OMDb par titre (original d'abord s'il est connu) et année.
- [x] TMDB seule : note TMDB, `source: 'tmdb'`, affichée « TMDB » partout où la note apparaît.
- [x] Correspondance sûre seulement : titres comparés après normalisation (minuscules, accents, ponctuation, article de tête « le, la, les, l', the ») et année égale à un an près. Plusieurs candidats aussi plausibles, ou pas d'année et un titre ambigu : `incertain`, avec les candidats.
- [x] Cache dans `chrome.storage.local` : 7 jours pour un film trouvé, 1 jour pour « introuvable » ; deux demandes identiques simultanées ne font qu'une requête. Pas de requête OMDb au-delà de 1 000 par jour : `erreur` avec le motif « quota ».
- [x] Aucune clé dans les journaux, les messages d'erreur renvoyés ni le cache.

### Détection (script injecté au clic)

- [ ] Rien ne s'exécute dans une page tant que l'utilisateur n'a pas ouvert le popup (ou utilisé le menu contextuel) : injection par `chrome.scripting` grâce à `activeTab`.
- [x] Lit les blocs JSON-LD `Movie` (y compris dans `@graph` et les tableaux) : nom, nom alternatif, année de `datePublished`, identifiant IMDb s'il figure dans `sameAs` ou `url`, affiche (`image`).
- [x] Lit en secours Open Graph `og:type = video.movie` (titre, image) quand aucun JSON-LD `Movie` n'existe.
- [x] Un JSON-LD invalide est ignoré sans erreur dans la console de la page.

### Popup (mode liste)

- [x] En-tête : logo, bouton Options. Ligne « N films sur domaine » et filtre « Note mini » (Toutes, 5+, 7+, 8+), mémorisé.
- [x] Un film par ligne, trié par note décroissante : affiche miniature (ou tuile neutre), titre lié à la fiche IMDb (TMDB si pas d'identifiant IMDb), année, RT et Metacritic, pastille colorée.
- [x] Code couleur : moins de 5 rouge, 5 à 6,9 orange, 7 à 7,9 jaune, 8 et plus vert, gris sans note ; note écrite avec une virgule (« 7,6 ») ; contraste de la pastille 4,5:1 au moins.
- [x] Pendant la recherche : une ligne par film avec une pastille d'attente, remplacée dès que la note arrive.
- [x] États : aucune clé (« Ajoutez une clé pour voir les notes », bouton vers les options), aucun film (texte de la maquette), page interdite à l'extension (`brave://`, boutique, PDF : « Verdict ne peut pas lire cette page. »), quota atteint, erreur réseau.
- [x] Film incertain : ligne grise « à confirmer » qui liste les candidats ; un clic sur un candidat le retient pour ce titre (mémorisé dans le cache).
- [x] Raccourci `Alt+Maj+V` pour ouvrir le popup.

### Menu contextuel

- [x] Sur un texte sélectionné, « Chercher la note de « … » » : ouvre le popup avec ce titre (année détectée si la sélection en contient une entre parenthèses).

Relecture du 26 décembre 2026 : cases cochées d'après le code et les tests, sans essai dans Brave. Non cochées : manifeste 0.1.0 « aucune autre permission » (modifié par les specs 006 et 007 : `alarms`, `api.github.com`, `graphql.anilist.co`) ; icône « V » sur tuile noire (modifiée par la 1.0.3 : marteau sur tuile ambre) ; chargement dans `brave://extensions` (à vérifier à la main) ; « rien ne s'exécute avant le popup » (modifié par la spec 003 : les sites en mode pastilles lisent la page à chaque visite).

## Vérification

- Vitest : normalisation et comparaison des titres, choix `trouve` / `incertain`, couleur d'une note (bornes 4,9 ; 5 ; 6,9 ; 7 ; 7,9 ; 8), format « 7,6 », reconnaissance de la clé TMDB v3 ou v4, lecture JSON-LD (simple, `@graph`, tableau, invalide), cache (expiration, regroupement), compteur de quota. Réseau simulé, jamais d'appel réel dans les tests.
- Pages de test locales `tests/pages/` : fiche JSON-LD simple, JSON-LD en `@graph`, Open Graph seul, page sans film, JSON-LD invalide.
- Manuel dans Brave : les trois cas de clés (OMDb seule, TMDB seule, les deux) sur une fiche Allociné, une fiche IMDb et une fiche Letterboxd ; popup et options en clair et en sombre ; clavier seul ; console du service worker sans erreur.

## Hors périmètre

- Détection générique des affiches et des « Titre (année) », filtre « atténuer », « repérer sur la page » : 0.2.
- Mode pastille, permissions par site, domaines changeants : 0.3.
- Adaptateurs dédiés (Netflix, Allociné en liste, modèle DLE…) : 0.4. En 0.1, une page de liste n'est reconnue que si elle publie du JSON-LD.
- Séries : 0.5. Anglais, page d'installation définitive, Release automatique, vérification de version : 1.0.

## Décisions

Validées le 3 décembre 2026 : menu contextuel dès la 0.1 ; le titre ouvre la fiche IMDb (fiche TMDB si le film n'a pas d'identifiant IMDb).

## Notes de livraison

- 60 tests Vitest (logique, cache, quota, clients avec réseau simulé, détection sur les pages de test, contrôles du paquet), ESLint sans erreur, zip de 27 fichiers.
- Chargée dans Chromium 14x par Playwright : aucune erreur ni avertissement de manifeste. Parcours vérifié avec TMDB et OMDb simulés : popup sans clé, options (enregistrement, test des deux clés, quota), sélection du menu contextuel, liste de cinq films triés par note, film incertain puis choix retenu à la réouverture, filtre 7+, clair et sombre, aucune erreur de console.
- Choix faits en route : les titres qui ne diffèrent que par un numéro (« Taxi », « Taxi 2 », « Rocky II ») ne sont jamais confondus ; un homonyme l'emporte s'il a au moins 20 fois plus de votes (et 50 au moins) ; « incertain » est gardé un jour, un choix de l'utilisateur 7 jours.
- Bogue évité : les noms de messages `_locales` avec un tiret font refuser l'extension sans message ; un test le vérifie désormais.
- **Non vérifié** : la détection réelle dans un onglet par `activeTab` (impossible à simuler, testée sur jsdom et en fonction autonome), le vrai `chrome.action.openPopup()` depuis le menu contextuel, les vraies API TMDB et OMDb avec de vraies clés, le rendu dans Brave lui-même. À faire à la main : charger le dossier dans Brave, saisir les clés, ouvrir une fiche Allociné, IMDb et Letterboxd, puis sélectionner un titre et faire clic droit.
