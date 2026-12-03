# 006 : version 1.0, publication

- Statut : livrée (3 décembre 2026)
- Lot : 1.0 (docs/PLAN.md § 8)

## Contexte

Les fonctions sont là (0.1 à 0.5). La 1.0 rend Verdict installable et maintenable sans moi : une page qui explique l'installation, un zip publié automatiquement à chaque version, un avis quand une version plus récente existe, l'anglais, et des visuels propres. Aucune nouvelle fonction de notation.

## Critères d'acceptation

### Page d'installation (`site/`, gharel.github.io/verdict)

- [x] Une page : à quoi sert Verdict (une phrase et deux captures : liste et pastilles), bouton « Télécharger Verdict » vers le zip de la dernière Release, installation en 4 étapes (dézipper, `brave://extensions`, mode développeur, « Charger l'extension non empaquetée »), clés TMDB et OMDb (où les prendre, une seule suffit), mise à jour (remplacer le dossier puis ⟳), confidentialité (seuls titre et année partent vers TMDB et OMDb, clés gardées dans le navigateur, aucune statistique).
- [x] Le lien de téléchargement vise `releases/latest/download/verdict.zip` (nom fixe), donc la page n'a pas à changer à chaque version.
- [x] Socle shadcn, marque neutre, clair et sombre, `darkreader-lock` ; aucune ressource distante (polices et images dans `site/`).
- [x] 320 px et 1280 px sans débordement horizontal.
- [x] **Aucun site de streaming nommé ni montré** : captures faites sur les pages de test locales, sites « dédiés » décrits comme « IMDb, Letterboxd, AlloCiné, Netflix et quelques autres ».

### Release automatique

- [x] Nouveau workflow `.github/workflows/release.yml`, déclenché par un tag `v*` : `npm ci`, lint, tests, vérification que le tag égale la version du manifeste (échec sinon), zip, Release GitHub avec deux pièces jointes : `verdict-<version>.zip` et `verdict.zip` (pour le lien fixe).
- [x] Notes de Release reprises de la section « Notes de livraison » de la spec de la version (ou générées par GitHub à défaut).
- [x] Actions épinglées par SHA, permissions du jeton limitées à `contents: write`.

### Avis de nouvelle version

- [x] Le service worker interroge `https://api.github.com/repos/gharel/verdict/releases/latest` au plus une fois par 24 h (alarme `chrome.alarms` ou au réveil), sans clé, sans autre donnée envoyée.
- [x] Si `tag_name` est plus récent que la version installée : bandeau dans les options et ligne discrète au pied du popup, « Verdict X.Y.Z est disponible », lien vers la page d'installation.
- [x] Interrupteur « Vérifier les nouvelles versions » dans les options, activé par défaut ; désactivé, aucune requête vers GitHub.
- [x] Échec réseau ou quota GitHub : silence, nouvel essai le lendemain.
- [x] Nouvelle autorisation `https://api.github.com/*` et permission `alarms` : ADR 0004 (déjà annoncé par l'ADR 0003).

### Anglais

- [x] `_locales/en/messages.json` complet ; `default_locale` reste `fr`. Brave en anglais affiche l'extension en anglais, tout autre langue en français.
- [x] Le catalogue de secours (`chargerTextes`) suit la langue de l'interface (`chrome.i18n.getUILanguage()`).
- [x] Nombres et dates selon la langue (« 1 000 » ou « 1,000 », « 7,4 » ou « 7.4 »).
- [x] Test : mêmes clés en `fr` et `en`, mêmes paramètres `$NOM$`, aucun caractère de contrôle.
- [x] Page d'installation en français seulement (hors périmètre pour l'anglais).

### Icônes et captures

- [x] Icône relue à 16 px sur barre claire et sombre (une seule couleur, lisible), PNG 16 à 128 régénérés par `npm run icones`.
- [x] Script `outils/captures.mjs` (Playwright) qui produit les captures du site et du README depuis les pages de test : popup en liste (clair, sombre), pastilles sur une grille d'affiches, options. Notes simulées, jamais de vraie clé.

### Finitions

- [x] README à jour (installation, clés, développement), `docs/PLAN.md` § 8 coché.
- [x] Version `1.0.0`, tag `v1.0.0`, Release publiée par le workflow.

## Vérification

- Vitest : comparaison de versions (`0.5.4` < `1.0.0`, `1.0.0` = `v1.0.0`), décision « vérifier ou non » (24 h, interrupteur), catalogues `fr`/`en` alignés.
- Playwright : site à 320 et 1280 px, clair et sombre ; popup et options en anglais (`--lang=en`) ; avis de version avec une réponse GitHub simulée.
- Release : tag de test `v1.0.0-rc.1` sur une branche, zip téléchargé puis chargé dans Brave.
- Manuel dans Brave : installation depuis la page en suivant les 4 étapes, à partir d'un dossier vide.

## Hors périmètre

- Chrome Web Store, Firefox, mobile (décision du 3 décembre 2026).
- Mise à jour automatique du dossier (impossible pour une extension non empaquetée).
- Autres langues que le français et l'anglais ; page d'installation en anglais.
- Suivi des épisodes, nouvelles sources de notes.

## Notes de livraison

- **Installation** : page https://gharel.github.io/verdict/ avec bouton de téléchargement (lien fixe `releases/latest/download/verdict.zip`), installation en 4 étapes, clés, mise à jour, confidentialité. Le zip contient maintenant un dossier `verdict/`, prêt à charger après dézippage.
- **Nouvelle version** : vérification une fois par jour (permission `alarms`, accès `api.github.com`, ADR 0004), bandeau dans les options et ligne au pied du popup, interrupteur « Vérifier les nouvelles versions » (activé par défaut).
- **Anglais** : l'extension suit la langue de Brave (anglais si Brave est en anglais, français sinon), y compris les notes (7.6 ou 7,6), les nombres (1,000 ou 1 000) et l'heure.
- **Pastilles** : la bulle d'une pastille reste dans la fenêtre (décalée près des bords, au-dessus si la place manque en bas).
- **Options** : les interrupteurs restent à droite des textes longs ; plus de vide sous une liste de sites vide.
- Icône relue à 16 px sur barres claire et sombre : gardée telle quelle. Captures produites par `npm run captures` sur une page de démonstration, notes simulées.
- Vérifié : Vitest (148 tests), ESLint, Chromium en français et en anglais (options, popup, avis de version avec réponse GitHub simulée, interrupteur), page d'installation à 320 et 1280 px en clair et en sombre. Non vérifié : Brave lui-même, une vraie réponse de l'API GitHub avant la première Release.
- Hors 1.0 : les recherches TMDB restent en `fr-FR` même en anglais (titres renvoyés en français) ; la page d'installation est en français seulement.
- 1.0.1 : l'infobulle d'une pastille s'ouvre dans la couche supérieure du navigateur (API `popover`), donc jamais coupée par un conteneur de la page ni cachée dessous ; elle reste ouverte 350 ms après la sortie de la pastille, le temps d'y aller (lien IMDb), et se ferme au défilement ou avec Échap. « 1 épisode noté » au singulier. Popup : ligne « site autorisé » sous les modes, avec le bouton « Autoriser ce site » (ou « Gérer les sites »). Mentions : Verdict n'est affilié ni à IMDb, ni à OMDb, ni à TMDB ; notes IMDb via l'API OMDb ; mention TMDB exigée par ses conditions, dans les options, la page d'installation et le README.
- 1.0.2 : la ligne du site en cours n'apparaît plus que pour des pastilles provisoires (autorisation de Brave refusée ou fermée) : « Pastilles pour cette visite seulement · Garder sur ce site », le lien redemande l'accès. Site autorisé ou mode liste : aucune ligne, l'onglet « Pastilles sur la page » suffit ; elle remplace l'ancienne alerte.
- 1.0.3 : nouvelle icône choisie parmi six propositions : marteau de juge blanc, centré, sur tuile ambre (teinte 75, `#855904`, la couleur de Verdict sur la page perso) ; PNG, page d'installation et captures refaits. L'interface garde la marque neutre.
