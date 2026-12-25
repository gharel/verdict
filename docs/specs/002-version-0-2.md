# 002 : version 0.2, détection générique, repérer, seuils

- Statut : livrée (3 décembre 2026), lancée sur demande directe de l'utilisateur (« poursuis 0.2, puis 0.3 et 0.4 »)
- Lot : 0.2 (docs/PLAN.md § 8)

## Contexte

La 0.1 ne lit que les données structurées : une page de liste au modèle DLE (aucun JSON-LD, Open Graph « website ») n'affiche aucun film. La 0.2 reconnaît les films partout où un titre est suivi de son année, et les affiches dont le texte alternatif donne un titre.

## Critères d'acceptation

- [x] Le script de détection devient un fichier autonome (`src/content/detection.js`, script classique sans import) injecté par `chrome.scripting.executeScript({ files })` ; il expose `globalThis.__verdict` dans le monde isolé de l'extension, jamais à la page.
- [x] **« Titre (année) »** : liens, titres `h1` à `h6`, `strong`, `b`, `em`, `cite`, `dt`, `td`, `li`, `figcaption`, `span`, `p` dont tout le texte est « Titre (1888 à année courante + 2) », 110 caractères au plus. L'élément le plus intérieur est retenu.
- [x] **Affiches** : images portrait (hauteur sur largeur entre 1,25 et 1,65, 50 px de large au moins, mesurées ou par attributs) avec un texte alternatif de 2 à 100 caractères ; « affiche du film », « poster », « bande-annonce », « streaming », « VF », « VOSTFR » et le nom du site sont retirés du texte. Une image sans mesure n'est retenue que si son texte alternatif porte une année.
- [x] Un même film trouvé plusieurs fois (titre et affiche, colonne latérale) n'apparaît qu'une fois ; une occurrence sans année rejoint celle qui en a une.
- [x] Les films venus de la détection générique et **introuvables** ne sont pas listés un par un : une ligne « N titres de la page non reconnus » les résume.
- [x] **Repérer sur la page** : bouton cible sur chaque ligne (sauf titre sélectionné), qui fait défiler la page jusqu'au film et l'entoure 2 secondes, défilement instantané si le mouvement est réduit.
- [x] **Seuils de couleur** modifiables dans les options (début de l'orange, du jaune, du vert ; de 0 à 10, croissants), appliqués au popup ; une valeur invalide est signalée et n'est pas enregistrée.

Relecture du 26 décembre 2026 : cases cochées d'après le code et les tests, sans essai dans Brave.

## Vérification

Vitest sur jsdom : article « Titre (année) », imbrication `li > b`, affiches avec attributs, page DLE, doublons, validation des seuils. Parcours Chromium : popup sur une page servie, repérer, seuils.

## Hors périmètre

Pastilles sur la page (0.3), adaptateurs dédiés (0.4).

## Notes de livraison

- Détection réécrite en script classique (`globalThis.__verdict`), partagée par le popup, les options et les pastilles. Pages de test `article.html` et `affiches.html`.
- Un texte qui contient deux années (« A (2010) et B (1972) ») n'est plus pris pour un titre.
- Popup : un seul ascenseur (la liste), pied toujours visible, plus de défilement horizontal (signalé par l'utilisateur, vérifié dans Chromium à 380 × 600).
- Vérifié : Vitest (99 tests), ESLint, Chromium avec API simulées. Non vérifié : Brave lui-même, API réelles.
