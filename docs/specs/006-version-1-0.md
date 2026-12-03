# 006 : version 1.0, publication

- Statut : proposée
- Lot : 1.0 (docs/PLAN.md § 8)

## Contexte

Les fonctions sont là (0.1 à 0.5). La 1.0 rend Verdict installable et maintenable sans moi : une page qui explique l'installation, un zip publié automatiquement à chaque version, un avis quand une version plus récente existe, l'anglais, et des visuels propres. Aucune nouvelle fonction de notation.

## Critères d'acceptation

### Page d'installation (`site/`, gharel.github.io/verdict)

- [ ] Une page : à quoi sert Verdict (une phrase et deux captures : liste et pastilles), bouton « Télécharger Verdict » vers le zip de la dernière Release, installation en 4 étapes (dézipper, `brave://extensions`, mode développeur, « Charger l'extension non empaquetée »), clés TMDB et OMDb (où les prendre, une seule suffit), mise à jour (remplacer le dossier puis ⟳), confidentialité (seuls titre et année partent vers TMDB et OMDb, clés gardées dans le navigateur, aucune statistique).
- [ ] Le lien de téléchargement vise `releases/latest/download/verdict.zip` (nom fixe), donc la page n'a pas à changer à chaque version.
- [ ] Socle shadcn, marque neutre, clair et sombre, `darkreader-lock` ; aucune ressource distante (polices et images dans `site/`).
- [ ] 320 px et 1280 px sans débordement horizontal.
- [ ] **Aucun site de streaming nommé ni montré** : captures faites sur les pages de test locales, sites « dédiés » décrits comme « IMDb, Letterboxd, AlloCiné, Netflix et quelques autres ».

### Release automatique

- [ ] Nouveau workflow `.github/workflows/release.yml`, déclenché par un tag `v*` : `npm ci`, lint, tests, vérification que le tag égale la version du manifeste (échec sinon), zip, Release GitHub avec deux pièces jointes : `verdict-<version>.zip` et `verdict.zip` (pour le lien fixe).
- [ ] Notes de Release reprises de la section « Notes de livraison » de la spec de la version (ou générées par GitHub à défaut).
- [ ] Actions épinglées par SHA, permissions du jeton limitées à `contents: write`.

### Avis de nouvelle version

- [ ] Le service worker interroge `https://api.github.com/repos/gharel/verdict/releases/latest` au plus une fois par 24 h (alarme `chrome.alarms` ou au réveil), sans clé, sans autre donnée envoyée.
- [ ] Si `tag_name` est plus récent que la version installée : bandeau dans les options et ligne discrète au pied du popup, « Verdict X.Y.Z est disponible », lien vers la page d'installation.
- [ ] Interrupteur « Vérifier les nouvelles versions » dans les options, activé par défaut ; désactivé, aucune requête vers GitHub.
- [ ] Échec réseau ou quota GitHub : silence, nouvel essai le lendemain.
- [ ] Nouvelle autorisation `https://api.github.com/*` et permission `alarms` : ADR 0004 (déjà annoncé par l'ADR 0003).

### Anglais

- [ ] `_locales/en/messages.json` complet ; `default_locale` reste `fr`. Brave en anglais affiche l'extension en anglais, tout autre langue en français.
- [ ] Le catalogue de secours (`chargerTextes`) suit la langue de l'interface (`chrome.i18n.getUILanguage()`).
- [ ] Nombres et dates selon la langue (« 1 000 » ou « 1,000 », « 7,4 » ou « 7.4 »).
- [ ] Test : mêmes clés en `fr` et `en`, mêmes paramètres `$NOM$`, aucun caractère de contrôle.
- [ ] Page d'installation en français seulement (hors périmètre pour l'anglais).

### Icônes et captures

- [ ] Icône relue à 16 px sur barre claire et sombre (une seule couleur, lisible), PNG 16 à 128 régénérés par `npm run icones`.
- [ ] Script `outils/captures.mjs` (Playwright) qui produit les captures du site et du README depuis les pages de test : popup en liste (clair, sombre), pastilles sur une grille d'affiches, options. Notes simulées, jamais de vraie clé.

### Finitions

- [ ] README à jour (installation, clés, développement), `docs/PLAN.md` § 8 coché.
- [ ] Version `1.0.0`, tag `v1.0.0`, Release publiée par le workflow.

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

(à remplir)
