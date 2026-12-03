# 007 : animés, note AniList

- Statut : proposée
- Lot : après 1.0 (version 1.1)

## Contexte

Sur les sites d'animés, la note affichée est souvent celle des visiteurs : sur voiranime.cx (thème WordPress « Madara »), 15 animés sur 16 de l'accueil ont 4,8 ou 4,9 sur 5 (relevé du 3 décembre 2026). Verdict n'aide pas encore : pas d'adaptateur pour ces sites, et IMDb ou TMDB retrouvent mal les titres en romaji (« Tensei Shitara Ken Deshita 2 ») et les suites (« 2nd Season »). AniList est la base de référence des animés, avec une API officielle, gratuite et **sans clé**.

## Critères d'acceptation

### Détection

- [ ] Adaptateur **Madara**, reconnu par le nom du site sans extension de domaine (`voiranime`) et par la structure du thème (`.page-item-detail .post-title a`, fiche `.post-title h1`), donc valable pour les autres sites d'animés qui l'utilisent.
- [ ] Fiche : titres **romaji**, **anglais** et **japonais** et **date de début** lus dans le bloc d'informations (`.summary-heading` / `.summary-content`) ; ils servent à la recherche, l'année au filtrage.
- [ ] Titre nettoyé : `(VF)`, `(VOSTFR)`, `(JAP)`, `(CN)` retirés ; `(2026)` lu comme année.
- [ ] Saison lue et retirée du titre : `2` final, `S2`, `Saison 2`, `Season 2`, `2nd Season`, `Part 2`.
- [ ] Une carte en double (VF et VOSTFR du même animé) ne déclenche qu'une recherche.
- [ ] Type `anime` pour tout titre venant de cet adaptateur. Ailleurs, un titre déjà reconnu par TMDB comme animation japonaise (genre 16, langue `ja`) passe aussi par AniList.

### Source AniList

- [ ] Requête GraphQL vers `https://graphql.anilist.co` : `Media(search, type: ANIME)`, plusieurs candidats, avec titres (romaji, anglais, japonais, synonymes), année, format, note moyenne (`averageScore`, sur 100), nombre de votants et adresse de la fiche.
- [ ] Correspondance sûre comme pour les films (titre proche parmi tous les titres connus, année à un an près si elle est connue) ; sinon pastille grise « à confirmer », jamais de note posée au hasard.
- [ ] **Saisons** : sur AniList, chaque saison est une fiche à part. « … 2 » cherche d'abord la fiche de la saison 2 (titre de suite, ou relation `SEQUEL` depuis la saison 1) ; la note affichée est celle de cette saison, et la bulle le dit (« Saison 2 »).
- [ ] Note convertie sur 10 (`averageScore` / 10, une décimale), mêmes couleurs et mêmes seuils que les autres notes. Sans `averageScore` (trop peu de votes, animé en cours de diffusion depuis peu), on prend la moyenne (`meanScore`) si au moins 50 votants, sinon gris « pas de note ».
- [ ] Bulle : « AniList 7,4 · 12 300 votants », saison éventuelle, lien « Voir sur AniList ». Popup : même ligne, étiquette « AniList » à la place de « IMDb ».
- [ ] Repli : un animé introuvable sur AniList est cherché comme une série (IMDb par OMDb, TMDB), comme aujourd'hui.
- [ ] Cache de 7 jours (1 jour pour un animé en cours ou introuvable) ; requêtes regroupées par lot pour respecter la limite d'AniList (30 par minute en charge) ; au-delà, les titres attendent leur tour au lieu d'échouer.

### Réglages et permissions

- [ ] Interrupteur « Notes AniList pour les animés » dans les options, activé par défaut ; désactivé, aucun appel à AniList.
- [ ] Nouvelle autorisation `https://graphql.anilist.co/*` : ADR 0005. Seul le titre (et l'année) part vers AniList, comme pour TMDB et OMDb.
- [ ] Mentions : « Notes d'animés : AniList » dans les options, la page d'installation et le README, avec la non-affiliation.

### Textes

- [ ] Nouveaux textes en français et en anglais (tests d'alignement existants).

## Vérification

- Vitest : nettoyage des titres et lecture des saisons (cas relevés sur voiranime.cx : « Shin Tennis no Ouji-sama: U-17 WORLD CUP S2 », « Tantei wa mou, Shindeiru. 2 », « Magic Knight Rayearth (2026) (VF) », « Paw and Palaces (JAP) ») ; correspondance AniList sur réponses enregistrées (titre romaji contre titre anglais, saison 2 par relation `SEQUEL`, homonymes, `averageScore` absent) ; clés de cache.
- Pages de test : `tests/pages/madara.html` (accueil) et `madara-fiche.html` (fiche), reprises de la structure réelle sans images.
- Chromium : popup et pastilles sur ces pages avec AniList simulé.
- Manuel dans Brave : voiranime.cx, accueil et une fiche, en vrai.

## Hors périmètre

- MyAnimeList (API officielle avec clé, ou Jikan non officielle) : AniList suffit et ne demande rien.
- Notes par épisode.
- Masquer ou corriger les étoiles du site : Verdict ne modifie pas les pages.
- Mangas et webtoons (même thème Madara sur d'autres sites).

## Notes de livraison

(à remplir)
