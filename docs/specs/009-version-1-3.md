# 009 : version 1.3, retours d’usage et notes de version

- Statut : livrée (24 décembre 2026)
- Lot : 1.3

## Contexte

Une revue de l’usage et de l’interface a relevé des défauts, tous validés pour correction.

## Critères d’acceptation

- [x] Un titre cherché par clic droit est toujours affiché avec sa note, quels que soient les filtres enregistrés.
- [x] Un nom de site long ou un titre long ne fait rien sortir de la fenêtre.
- [x] Si aucun titre n’est reconnu : « Titres non reconnus », services réellement consultés, clé TMDB conseillée si elle manque.
- [x] Après le choix d’un titre « à confirmer », la pastille « ? » de la page devient la note.
- [x] Les options s’ouvrent à la première installation ; la page d’installation parle de l’icône au marteau et ne prête plus d’adaptateur à IMDb.
- [x] La confidentialité des options cite AniList.
- [x] Au clavier, la sélection reste dans la liste après chaque mise à jour.
- [x] Fenêtre « Notes de version » dans les options.

## Vérification

Vitest (popup et pastilles avec un navigateur simulé), ESLint, Chromium : popup, options, pages de test.

## Notes de livraison

- Onglet « Séries » avec un filtre de note : le message parle des séries, et non plus des films.
- Options : le cache compte des « résultats gardés, 7 jours au plus », au singulier quand il n’y en a qu’un.
- Les options disent « la fenêtre de Verdict » au lieu de « popup » ; page d’erreur « introuvable » en français sur le site.
- Après la mise à jour, cliquez sur « Recharger » dans `brave://extensions`.

## Notes de livraison de la 1.3.0

- Un titre cherché par clic droit s’affiche toujours, même si un filtre était resté réglé.
- La pastille « ? » devient la note dès que le titre est choisi dans Verdict.
- Titres non reconnus annoncés clairement ; plus de débordement avec les noms et titres longs ; la place est gardée au clavier.
- Les options s’ouvrent à l’installation et proposent les notes de version.
- Après la mise à jour, cliquez sur « Recharger » dans `brave://extensions`.
