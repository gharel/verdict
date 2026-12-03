# Verdict

Extension pour Brave (et tout navigateur Chromium, sur ordinateur) qui affiche la note IMDb des films présents sur la page : dans une liste du popup, ou en pastille colorée à côté de chaque titre.

| Note | Couleur |
| --- | --- |
| moins de 5 | rouge |
| 5 à 6,9 | orange |
| 7 à 7,9 | jaune |
| 8 et plus | vert |

**État** : version 0.5 : films et séries (note globale et par saison), mode liste, pastilles sur les sites choisis, adaptateurs dédiés (Allociné, Netflix, Prime Video, Disney+, Canal+, SensCritique, Letterboxd, Flemmix, Wiflix). Plan dans [`docs/PLAN.md`](docs/PLAN.md), maquette sur https://gharel.github.io/verdict/maquette/.

## Essayer la 0.5

1. Télécharger le dépôt (bouton « Code », « Download ZIP ») et le dézipper.
2. Ouvrir `brave://extensions`, activer le **mode développeur**, cliquer sur **Charger l'extension non empaquetée** et choisir le dossier.
3. Dans les options de Verdict, coller une clé [OMDb](https://www.omdbapi.com/apikey.aspx) ou [TMDB](https://www.themoviedb.org/settings/api) (gratuites ; les deux pour les titres français et la note IMDb).
4. Sur une fiche de film (Allociné, IMDb, Letterboxd…), cliquer sur l'icône de Verdict ou `Alt+Maj+V`. Ailleurs : sélectionner un titre, clic droit, « Chercher la note ».
5. Pour voir les notes directement sur un site : dans le popup, onglet **Pastilles sur la page**, puis accepter l'autorisation pour ce site. Les sites choisis se gèrent dans les options.

## Développement

`npm ci`, puis `npm test`, `npm run lint`, `npm run zip`. Règles dans [`AGENTS.md`](AGENTS.md).

Les notes viennent de [OMDb](https://www.omdbapi.com) et de [TMDB](https://www.themoviedb.org), avec vos propres clés gratuites (une seule suffit). Aucune télémétrie : seuls le titre et l'année des films partent vers ces deux services.

Licence MIT.
