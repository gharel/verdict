# 007 : animés, note AniList

- Statut : livrée le 4 décembre 2026 (1.1.0)
- Lot : après 1.0 (version 1.1)

## Contexte

Sur les sites d'animés, la note affichée est souvent celle des visiteurs : sur voiranime.cx (thème WordPress « Madara »), 15 animés sur 16 de l'accueil ont 4,8 ou 4,9 sur 5 (relevé du 3 décembre 2026). Verdict n'aide pas encore : pas d'adaptateur pour ces sites, et IMDb ou TMDB retrouvent mal les titres en romaji (« Tensei Shitara Ken Deshita 2 ») et les suites (« 2nd Season »). AniList est la base de référence des animés, avec une API officielle, gratuite et **sans clé**.

## Critères d'acceptation

### Détection

- [x] Adaptateur **Madara**, reconnu par le nom du site sans extension de domaine (`voiranime`) et par la structure du thème (`.page-item-detail .post-title a`, fiche `.post-title h1`), donc valable pour les autres sites d'animés qui l'utilisent.
- [x] Fiche : titres **romaji**, **anglais** et **japonais** et **date de début** lus dans le bloc d'informations (`.summary-heading` / `.summary-content`) ; ils servent à la recherche, l'année au filtrage.
- [x] Titre nettoyé : `(VF)`, `(VOSTFR)`, `(JAP)`, `(CN)` retirés ; `(2026)` lu comme année.
- [x] Saison lue et retirée du titre : `2` final, `S2`, `Saison 2`, `Season 2`, `2nd Season`, `Part 2`.
- [x] Une carte en double (VF et VOSTFR du même animé) ne déclenche qu'une recherche.
- [x] Type `anime` pour tout titre venant de cet adaptateur. Ailleurs, un titre déjà reconnu par TMDB comme animation japonaise (genre 16, langue `ja`) passe aussi par AniList.

### Source AniList

- [x] Requête GraphQL vers `https://graphql.anilist.co` : `Media(search, type: ANIME)`, plusieurs candidats, avec titres (romaji, anglais, japonais, synonymes), année, format, note moyenne (`averageScore`, sur 100), nombre de votants et adresse de la fiche.
- [x] Correspondance sûre comme pour les films (titre proche parmi tous les titres connus, année à un an près si elle est connue) ; sinon pastille grise « à confirmer », jamais de note posée au hasard.
- [x] **Saisons** : sur AniList, chaque saison est une fiche à part. « … 2 » cherche d'abord la fiche de la saison 2 (titre de suite, ou relation `SEQUEL` depuis la saison 1) ; la note affichée est celle de cette saison, et la bulle le dit (« Saison 2 »).
- [x] Note convertie sur 10 (`averageScore` / 10, une décimale), mêmes couleurs et mêmes seuils que les autres notes. Sans `averageScore` (trop peu de votes, animé en cours de diffusion depuis peu), on prend la moyenne (`meanScore`) si au moins 50 votants, sinon gris « pas de note ».
- [x] Bulle : « AniList 7,4 · 12 300 votants », saison éventuelle, lien « Voir sur AniList ». Popup : même ligne, étiquette « AniList » à la place de « IMDb ».
- [x] Repli : un animé introuvable sur AniList est cherché comme une série (IMDb par OMDb, TMDB), comme aujourd'hui.
- [x] Cache de 7 jours (1 jour pour un animé en cours ou introuvable) ; requêtes regroupées par lot pour respecter la limite d'AniList (30 par minute en charge) ; au-delà, les titres attendent leur tour au lieu d'échouer.

### Réglages et permissions

- [x] Interrupteur « Notes AniList pour les animés » dans les options, activé par défaut ; désactivé, aucun appel à AniList.
- [x] Nouvelle autorisation `https://graphql.anilist.co/*` : ADR 0005. Seul le titre (et l'année) part vers AniList, comme pour TMDB et OMDb.
- [x] Mentions : « Notes d'animés : AniList » dans les options, la page d'installation et le README, avec la non-affiliation.

### Textes

- [x] Nouveaux textes en français et en anglais (tests d'alignement existants).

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

- **Animés** : adaptateur pour les sites au thème WordPress Madara, reconnu par le nom du site ou par sa structure (cartes `.page-item-detail.video`, fiche avec titres romaji ou japonais). Titres nettoyés (`(VF)`, `(VOSTFR)`, `(JAP)`, `(CN)`), année `(2026)` lue, saison lue (`2` final, `S2`, `Saison 2`, `Season 2`, `2nd Season`, `第2期`) ; VF et VOSTFR d'un même animé ne font qu'une ligne. Les vignettes dont le texte est un nom de fichier (« thumb_… ») ne sont plus prises pour des titres.
- **Note AniList** de la saison affichée, sur 10, sans clé : popup (« AniList, saison 2 · 12 300 votants ») et bulle des pastilles (« Voir sur AniList »). Saison 2 et suivantes par le nom de la fiche de suite, sinon par la relation `SEQUEL` depuis la saison 1. Sans note pondérée, moyenne brute à partir de 50 votants, sinon « pas de note ».
- Titres reconnus par TMDB ou OMDb comme animation japonaise : note AniList si la fiche est sûre, sinon note IMDb ou TMDB comme avant. Animé introuvable sur AniList : cherché comme une série.
- Sans clé OMDb ni TMDB, le popup montre quand même les animés de la page.
- Requêtes AniList groupées (8 demandes par requête GraphQL), 25 par minute au plus, 429 réessayé ; cache 7 jours, 1 jour pour un animé en cours ou introuvable. Interrupteur « Notes AniList pour les animés » dans les options (activé). Nouvelle autorisation `graphql.anilist.co` (ADR 0005) : Brave peut la signaler au rechargement.
- Écart à la spec : « Part 2 » reste dans le titre (c'est le nom de la fiche AniList) au lieu d'être lu comme une saison.
- Vérifié : Vitest (184 tests), ESLint, Chromium sur les pages de test Madara sans aucune clé, AniList simulé (popup, pastilles, bulle, fiche). Non vérifié : voiranime.cx et la vraie API AniList dans Brave.
