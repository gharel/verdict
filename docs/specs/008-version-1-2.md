# 008 : version 1.2, sites reconnus à leur structure

- Statut : livrée (23 décembre 2026)
- Lot : 1.2

## Contexte

Le dépôt est public et nommait des sites de streaming illégaux : dans les textes d'exemple de l'extension, le code, les tests et les documents. L'en-tête du popup attendait aussi sa publication depuis le 6 décembre.

## Critères d'acceptation

- [x] Aucun site de streaming illégal nommé dans les fichiers du dépôt ; exemples pris sur un site légal ou sur des adresses réservées aux tests.
- [x] Les pages au modèle DLE et au thème Madara gardent leur lecture dédiée, reconnue à la structure de la page : elle marche donc aussi quand le site change de nom.
- [x] Un test fixe la liste des sites nommés par l'extension.
- [x] Logo « gh. » dans l'en-tête du popup, à côté des options.

## Vérification

Vitest (pages de test au modèle DLE et au thème Madara, sur des noms d'hôte quelconques), ESLint, Chromium : popup, options et pages de test.

## Notes de livraison

- Logo « gh. » dans l'en-tête du popup : il mène aux autres projets.
- Les sites sont reconnus à la structure de leurs pages et non plus à leur nom : la lecture continue quand un site change d'adresse.
- L'exemple d'adresse des options est un site légal.
- Après la mise à jour, cliquez sur « Recharger » dans `brave://extensions`.
