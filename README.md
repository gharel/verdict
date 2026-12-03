# Verdict

Extension pour Brave (et tout navigateur Chromium, sur ordinateur) qui affiche la note IMDb des films présents sur la page : dans une liste du popup, ou en pastille colorée à côté de chaque titre.

| Note | Couleur |
| --- | --- |
| moins de 5 | rouge |
| 5 à 6,9 | orange |
| 7 à 7,9 | jaune |
| 8 et plus | vert |

**État** : en préparation. Plan dans [`docs/PLAN.md`](docs/PLAN.md), maquette sur https://gharel.github.io/verdict/maquette/.

Les notes viennent de [OMDb](https://www.omdbapi.com) et de [TMDB](https://www.themoviedb.org), avec vos propres clés gratuites (une seule suffit). Aucune télémétrie : seuls le titre et l'année des films partent vers ces deux services.

Licence MIT.
