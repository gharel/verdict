# ADR 0002 : sources des notes

- Statut : accepté le 3 décembre 2026
- Contexte : `docs/PLAN.md` § 2

## Contexte

IMDb n'a pas d'API publique gratuite. Les pages visitées sont souvent françaises : les titres le sont aussi (« Le Parrain »), alors qu'IMDb et OMDb cherchent surtout par titre original ou anglais.

## Options

| Source | Apporte | Limite |
| --- | --- | --- |
| OMDb (clé gratuite) | Note IMDb, Rotten Tomatoes, Metacritic, votes | 1 000 requêtes par jour ; recherche faible en titres français |
| TMDB (clé gratuite) | Recherche en français, identifiant IMDb, note TMDB | Pas de note IMDb |
| Lecture des pages IMDb | Note IMDb sans clé | Contraire aux conditions d'IMDb, fragile, à proscrire |

## Décision

**TMDB puis OMDb**, chacun avec la clé personnelle de l'utilisateur, et **une seule clé suffit** :

- les deux : TMDB trouve le film et son identifiant IMDb, OMDb donne les notes ;
- OMDb seule : recherche par titre et année, note IMDb ;
- TMDB seule : note TMDB, toujours signalée comme telle.

Aucune clé dans le dépôt. Pas de lecture des pages IMDb.

## Conséquences

- Les options expliquent ce que chaque clé apporte et testent la clé saisie.
- Le cache (7 jours) et le regroupement des requêtes ménagent le quota OMDb, compté et affiché.
