# 005 : version 0.5, séries

- Statut : livrée (3 décembre 2026) : notes globales et par saison, pas de suivi des épisodes
- Lot : 0.5 (docs/PLAN.md § 8)

## Contexte

Les sites visés mêlent films et séries (Netflix, Prime Video, Disney+, Canal+, rubrique « séries » des sites au modèle DLE). Jusqu'en 0.4, une série est cherchée comme un film : au mieux introuvable, au pire confondue avec un film du même nom. La 0.5 reconnaît les séries et affiche leur note IMDb, avec la même règle de prudence que pour les films.

## Critères d'acceptation

### Réglage

- [x] L'interrupteur « Inclure les séries » des options devient actif, **activé par défaut**. Désactivé : aucune série n'est cherchée ni affichée, et le comportement est celui de la 0.4.

### Détection : savoir si c'est une série

- [x] Chaque titre détecté porte un **type** : `film`, `serie` ou `inconnu`.
- [x] Données structurées : `TVSeries` et `TVSeason` (avec la série parente) donnent `serie` ; Open Graph `video.tv_show` aussi.
- [x] Indices dans le texte : « Saison 2 », « S02 », « – Saison 3 », « Season 1 », « (série) », « Mini-série » donnent `serie` et sont **retirés du titre** cherché (« Dexter : Resurrection – Saison 2 » → « Dexter : Resurrection », saison 2).
- [x] Indices dans l'adresse du lien ou de la page : un chemin qui contient `serie`, `series`, `tv-show` ou `/tv/` donne `serie` (modèle DLE : `/serie-en-streaming/`, relevé le 3 décembre 2026).
- [x] Adaptateurs : Allociné (`/series/`), SensCritique (`/serie/`), Letterboxd (aucune série), Netflix, Prime Video, Disney+ et Canal+ donnent `inconnu` quand la page ne le dit pas.

### Recherche

- [x] `serie` : TMDB `/search/tv` puis `/tv/{id}/external_ids` pour l'identifiant IMDb ; OMDb `type=series`.
- [x] `film` : inchangé (0.4).
- [x] `inconnu` : recherche des deux types (TMDB `/search/multi`, ou OMDb sans `type`). La correspondance retient le meilleur candidat **tous types confondus** avec les règles actuelles (titre proche, année à un an près si elle est connue, domination nette). Un film et une série du même nom à égalité donnent « à confirmer », avec le type écrit dans chaque choix.
- [ ] Année d'une série : comparée à l'**année de première diffusion** ; une année de saison (« Saison 3 (2024) ») ne compte que si elle tombe dans la période de diffusion.
- [x] Note : celle **de la série entière** sur IMDb (pas de la saison). Avec TMDB seule, la note TMDB de la série.
- [x] Le cache distingue les types (`film:…`, `serie:…`, `tout:…` pour un type inconnu) ; les entrées 0.4 des films restent valides.
- [x] Quota OMDb : la recherche d'un type inconnu coûte au plus une requête de plus qu'en 0.4 (mesurée et notée à la livraison).

### Notes par saison

- [x] Note d'une saison : avec OMDb, **moyenne des notes IMDb de ses épisodes** (`?i=…&Season=N`, une requête par saison) ; avec TMDB seule, la note TMDB de la saison (`/tv/{id}/season/{n}`), ou à défaut la moyenne de ses épisodes notés. Le nombre d'épisodes notés est gardé.
- [x] Saison détectée sur la page (« Saison 2 ») : sa note est cherchée avec la série et affichée **à côté de la note globale** (popup et bulle de la pastille). La pastille garde la note globale.
- [x] Toutes les saisons : dans le popup, un bouton « Notes par saison » sous une série déplie la liste des saisons et leur note, chargées **à la demande** (pas de requête tant qu'on ne déplie pas).
- [x] Cache 7 jours par saison ; une saison en cours de diffusion, 1 jour.

### Affichage

- [x] Liste du popup : sous le titre, « Série · 2019–2023 » ou « Série · depuis 2021 » ; la saison détectée est rappelée (« saison 2 »). Les films restent « 2010 ».
- [x] Pastille : même code couleur ; la bulle écrit « Série », la période et le nombre de saisons si connu.
- [ ] Le filtre « Note mini » et le menu contextuel « Chercher la note » traitent les séries comme les films (la sélection est de type `inconnu`).
- [x] Textes : « Série », « Film » (dans les choix à confirmer), « depuis $ANNÉE$ », « saison $N$ », dans `_locales/fr`.

Relecture du 26 décembre 2026 : cases cochées d'après le code et les tests, sans essai dans Brave ; « Mini-série » est reconnu entre parenthèses. Non cochées : année d'une saison (le code n'a pas de borne de fin de diffusion) ; menu contextuel (non codé à ce jour : la sélection est cherchée comme un film, pas avec un type inconnu).

## Vérification

- Vitest : extraction des indices de saison (« – Saison 2 », « S02E05 », « Season 1 », titres qui contiennent un nombre sans être une saison : « 12 12 12 », « 1917 ») ; type déduit des données structurées et des adresses ; correspondance film contre série du même nom (« Fargo » 1996 et 2014, « The Office ») ; année de première diffusion ; clés de cache ; réglage désactivé.
- Recherche : réponses TMDB `/search/tv`, `/search/multi`, `/tv/{id}/external_ids` et OMDb `type=series` simulées.
- Pages de test : rubrique séries au modèle DLE (structure relevée), fiche JSON-LD `TVSeries`, page mêlant films et séries.
- Chromium : popup et pastilles sur ces pages, API simulées. Brave à la main : un site au modèle DLE (films et séries), Netflix, une fiche série d'Allociné.

## Hors périmètre

- Note par épisode affichée à part, suivi des épisodes vus, notifications de nouvelle saison.
- Animés sur des sites dédiés (pas d'adaptateur ajouté ici).

## Notes de livraison

- Note de saison : moyenne IMDb des épisodes notés par OMDb (une requête par saison, gardée 7 jours, 1 jour si la saison est en cours) ; TMDB seule : note TMDB de la saison ou moyenne de ses épisodes.
- Avec TMDB seule, la fiche détaillée est maintenant toujours lue : le lien mène à la fiche IMDb quand TMDB connaît l'identifiant.
- Type inconnu : TMDB `/search/multi` (personnes écartées) ou OMDb sans `type` (épisodes et jeux écartés) ; pas de requête OMDb de plus qu'en 0.4.
- Le compte du popup dit « titres » ; la bulle d'une pastille survolée passe au-dessus des pastilles voisines.
- Vérifié : Vitest (128 tests), ESLint, Chromium sur une rubrique séries au modèle DLE avec API simulées (popup, saisons dépliées, pastilles et bulle). Non vérifié : Brave, vraies API (notamment la forme réelle des réponses `Season=` d'OMDb), Allociné et Netflix en séries.
- 0.5.1, après essai dans Brave (mode pastilles actif, aucune pastille sur un site au modèle DLE) : ses cartes n'ont pas d'année dans le titre, donc la plupart des titres restaient « à confirmer » et rien n'était posé. L'adaptateur DLE lit maintenant l'année dans « Date de sortie » (fiche masquée de la carte), et le carrousel donne le titre complet (alt de l'image) et le titre original. Une pastille grise « ? » marque les titres à confirmer, « – » ceux sans note. Vérifié dans Chromium sur la vraie page servie localement (le site renvoie 403 au navigateur automatisé).
- Options : champ « Ajouter un site » (adresse saisie, demande d'accès à ce site, ajout à la liste).
- 0.5.2 : diagnostic dans Brave : l'extension tournait encore en 0.1 (installée à 21 h 14, service worker 0.1.0, aucun accès au site), les pages étant relues sur le disque. D'où les clés de textes brutes, le mode pastilles sans effet et « Accès refusé » dans les options (la 0.1 ne déclare pas d'accès facultatif). Popup et options détectent l'écart de version et proposent « Recharger Verdict » (`chrome.runtime.reload`, non vérifiable en test automatisé : Chromium désactive une extension chargée en ligne de commande quand elle se recharge).
- Filtre « Tout · Films · Séries » avec les nombres, dans le popup.
- Pastilles centrées sous un titre centré ; placement en style en ligne prioritaire, car les règles de la page (`* { margin: 0 }`) l'emportent sur `:host`.
- 0.5.3 : 25 textes contenaient un caractère de contrôle à la place de « : » ou « ? » (affiché comme un carré) ; restaurés, et un test interdit désormais tout caractère de contrôle dans `_locales`. Pastille coupée par un conteneur à hauteur fixe (carrousel du modèle DLE) : elle passe au coin de l'affiche, revérifiée quand la carte change de taille (affiches chargées après la pose). « Notes par saison » devient un bouton encadré avec chevron.
- 0.5.4 : sur un site au modèle DLE, la coupure vient de `.owl-stage-outer` (255 px, posé par le carrousel après chargement), quatre niveaux au-dessus de la carte : la vérification remonte désormais dix ancêtres, est relancée au chargement de la page et à chaque balayage, et s'applique aussi aux titres repris ailleurs sur la page (cadre : le lien qui contient le titre). Options : zones de message vides masquées, marges par défaut des paragraphes et titres annulées (grands vides sous les champs).
