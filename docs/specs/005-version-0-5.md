# 005 : version 0.5, séries

- Statut : proposée (3 décembre 2026)
- Lot : 0.5 (docs/PLAN.md § 8)

## Contexte

Les sites visés mêlent films et séries (Netflix, Prime Video, Disney+, Canal+, rubrique « séries » de Flemmix et Wiflix). Jusqu'en 0.4, une série est cherchée comme un film : au mieux introuvable, au pire confondue avec un film du même nom. La 0.5 reconnaît les séries et affiche leur note IMDb, avec la même règle de prudence que pour les films.

## Critères d'acceptation

### Réglage

- [ ] L'interrupteur « Inclure les séries » des options devient actif, **activé par défaut**. Désactivé : aucune série n'est cherchée ni affichée, et le comportement est celui de la 0.4.

### Détection : savoir si c'est une série

- [ ] Chaque titre détecté porte un **type** : `film`, `serie` ou `inconnu`.
- [ ] Données structurées : `TVSeries` et `TVSeason` (avec la série parente) donnent `serie` ; Open Graph `video.tv_show` aussi.
- [ ] Indices dans le texte : « Saison 2 », « S02 », « – Saison 3 », « Season 1 », « (série) », « Mini-série » donnent `serie` et sont **retirés du titre** cherché (« Dexter : Resurrection – Saison 2 » → « Dexter : Resurrection », saison 2).
- [ ] Indices dans l'adresse du lien ou de la page : un chemin qui contient `serie`, `series`, `tv-show` ou `/tv/` donne `serie` (Flemmix et Wiflix : `/serie-en-streaming/`, relevé le 3 décembre 2026).
- [ ] Adaptateurs : Allociné (`/series/`), SensCritique (`/serie/`), Letterboxd (aucune série), Netflix, Prime Video, Disney+ et Canal+ donnent `inconnu` quand la page ne le dit pas.

### Recherche

- [ ] `serie` : TMDB `/search/tv` puis `/tv/{id}/external_ids` pour l'identifiant IMDb ; OMDb `type=series`.
- [ ] `film` : inchangé (0.4).
- [ ] `inconnu` : recherche des deux types (TMDB `/search/multi`, ou OMDb sans `type`). La correspondance retient le meilleur candidat **tous types confondus** avec les règles actuelles (titre proche, année à un an près si elle est connue, domination nette). Un film et une série du même nom à égalité donnent « à confirmer », avec le type écrit dans chaque choix.
- [ ] Année d'une série : comparée à l'**année de première diffusion** ; une année de saison (« Saison 3 (2024) ») ne compte que si elle tombe dans la période de diffusion.
- [ ] Note : celle **de la série entière** sur IMDb (pas de la saison). Avec TMDB seule, la note TMDB de la série.
- [ ] Le cache distingue film et série (`film:…`, `serie:…`) ; les entrées 0.4 restent valides.
- [ ] Quota OMDb : la recherche d'un type inconnu coûte au plus une requête de plus qu'en 0.4 (mesurée et notée à la livraison).

### Affichage

- [ ] Liste du popup : sous le titre, « Série · 2019–2023 » ou « Série · depuis 2021 » ; la saison détectée est rappelée (« saison 2 »). Les films restent « 2010 ».
- [ ] Pastille : même code couleur ; la bulle écrit « Série », la période et le nombre de saisons si connu.
- [ ] Le filtre « Note mini » et le menu contextuel « Chercher la note » traitent les séries comme les films (la sélection est de type `inconnu`).
- [ ] Textes : « Série », « Film » (dans les choix à confirmer), « depuis $ANNÉE$ », « saison $N$ », dans `_locales/fr`.

## Vérification

- Vitest : extraction des indices de saison (« – Saison 2 », « S02E05 », « Season 1 », titres qui contiennent un nombre sans être une saison : « 12 12 12 », « 1917 ») ; type déduit des données structurées et des adresses ; correspondance film contre série du même nom (« Fargo » 1996 et 2014, « The Office ») ; année de première diffusion ; clés de cache ; réglage désactivé.
- Recherche : réponses TMDB `/search/tv`, `/search/multi`, `/tv/{id}/external_ids` et OMDb `type=series` simulées.
- Pages de test : rubrique séries au modèle DLE (structure Flemmix relevée), fiche JSON-LD `TVSeries`, page mêlant films et séries.
- Chromium : popup et pastilles sur ces pages, API simulées. Brave à la main : Flemmix (films et séries), Netflix, une fiche série d'Allociné.

## Hors périmètre

- Note par saison ou par épisode.
- Suivi des épisodes vus, notifications de nouvelle saison.
- Animés sur des sites dédiés (pas d'adaptateur ajouté ici).

## Notes de livraison

À remplir à la livraison.
