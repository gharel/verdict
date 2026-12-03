# ADR 0005 : notes d'animés par AniList

- Statut : accepté le 4 décembre 2026
- Contexte : ADR 0002, spec 007

## Contexte

Les sites d'animés affichent la note de leurs visiteurs (presque toujours 4,8 ou 4,9 sur 5). IMDb et TMDB retrouvent mal les titres en romaji et les suites (« 2nd Season »), et y notent la série entière, pas la saison. AniList est la base de référence des animés : API GraphQL officielle, gratuite, **sans clé**, une fiche par saison.

## Décision

- Accès réseau à `https://graphql.anilist.co/*`, depuis le service worker seulement.
- Seuls le titre (et ses variantes : romaji, anglais, japonais) et un identifiant de fiche partent vers AniList ; ni cookie (`credentials: 'omit'`), ni clé, ni adresse de la page.
- Requêtes regroupées (alias GraphQL, 8 demandes par requête) et limitées à 25 par minute ; un refus 429 est réessayé après `Retry-After`.
- Cache de 7 jours, 1 jour pour un animé en cours de diffusion ou introuvable.
- Interrupteur « Notes AniList pour les animés » dans les options, activé par défaut ; désactivé, aucune requête vers AniList.
- MyAnimeList écarté : API officielle avec clé, ou Jikan non officielle.

## Conséquences

- Brave annonce à l'installation l'accès à `graphql.anilist.co`.
- Les animés ont une note même sans clé OMDb ni TMDB.
- Mentions : Verdict n'est pas affilié à AniList ; les notes viennent de son API publique.
