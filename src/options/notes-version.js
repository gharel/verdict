// Notes de version montrées dans les options (fenêtre de notes.js), la plus récente d’abord.
// À chaque version publiée : ajouter son entrée en tête, en français et en anglais.

/** @type {{ version: string, date: string, points: string[] }[]} */
export const NOTES = [
  {
    version: '1.3.1',
    date: '27 décembre 2026',
    points: [
      'Onglet « Séries » avec un filtre de note : le message parle des séries, et non plus des films.',
      'Options : le cache compte des « résultats gardés, 7 jours au plus », au singulier quand il n’y en a qu’un.',
      'Les options disent « la fenêtre de Verdict » au lieu de « popup ».',
    ],
  },
  {
    version: '1.3.0',
    date: '24 décembre 2026',
    points: [
      'Un titre cherché par clic droit s’affiche toujours avec sa note, même si un filtre était resté réglé.',
      'La pastille « ? » devient la note dès que vous choisissez le bon titre dans Verdict.',
      'Quand aucun titre n’est reconnu, Verdict le dit clairement, cite les services consultés et conseille la clé TMDB si elle manque.',
      'Sur les sites au nom long et pour les titres à rallonge, plus rien ne dépasse de la fenêtre.',
      'Au clavier, vous restez à votre place dans la liste.',
      'Les options s’ouvrent à la première installation.',
      'Les options disent aussi que le titre des animés part vers AniList.',
      'Les notes de version se consultent depuis les options.',
    ],
  },
  {
    version: '1.2.0',
    date: '23 décembre 2026',
    points: [
      'Les pages au modèle DLE et au thème Madara sont reconnues à leur structure : la lecture continue quand un site change d’adresse.',
      'Le logo « gh. », en haut de la fenêtre, mène aux autres projets.',
    ],
  },
  {
    version: '1.1.0',
    date: '4 décembre 2026',
    points: [
      'Les animés ont la note AniList de la saison affichée, sans aucune clé ; une option permet de la désactiver.',
      'Les sites d’animés au thème Madara sont lus, et les versions doublée et sous-titrée d’un animé ne font qu’une ligne.',
    ],
  },
  {
    version: '1.0.3',
    date: '3 décembre 2026',
    points: ['Nouvelle icône : un marteau de juge blanc sur fond ambre.'],
  },
  {
    version: '1.0.2',
    date: '3 décembre 2026',
    points: ['« Garder sur ce site » ne s’affiche plus que si les pastilles ne valent que pour la visite en cours.'],
  },
  {
    version: '1.0.1',
    date: '3 décembre 2026',
    points: [
      'La bulle d’une pastille n’est plus jamais coupée, et vous avez le temps d’y aller pour suivre son lien.',
      'La fenêtre propose d’autoriser le site en cours.',
    ],
  },
  {
    version: '1.0.0',
    date: '3 décembre 2026',
    points: [
      'Verdict signale les nouvelles versions, une fois par jour ; une option permet de l’arrêter.',
      'L’extension est disponible en anglais quand le navigateur est en anglais.',
      'Une page d’installation explique la mise en route en quatre étapes.',
    ],
  },
  {
    version: '0.5.4',
    date: '3 décembre 2026',
    points: ['Les pastilles des carrousels et des titres répétés sur une page s’affichent mieux.'],
  },
  {
    version: '0.5.3',
    date: '3 décembre 2026',
    points: [
      'Les textes n’affichent plus de carrés à la place de certains signes.',
      'Une pastille coupée dans un carrousel passe au coin de l’affiche.',
      '« Notes par saison » est devenu un vrai bouton.',
    ],
  },
  {
    version: '0.5.2',
    date: '3 décembre 2026',
    points: [
      'Verdict propose de se recharger quand le navigateur garde une ancienne version.',
      'La liste se filtre entre tout, films et séries.',
      'Les pastilles sont centrées sous les titres centrés.',
    ],
  },
];

/** @type {typeof NOTES} */
export const NOTES_EN = [
  {
    version: '1.3.1',
    date: 'December 27, 2026',
    points: [
      '“TV shows” tab with a rating filter: the message is now about TV shows, not movies.',
      'Options: the cache counts “results kept for up to 7 days”, in the singular when there is only one.',
    ],
  },
  {
    version: '1.3.0',
    date: '24 December 2026',
    points: [
      'A title looked up with a right-click is always shown with its rating, even if a filter was still set.',
      'The “?” badge turns into the rating as soon as you pick the right title in Verdict.',
      'When no title is recognised, Verdict says so, names the services it asked and suggests the TMDB key if it is missing.',
      'Long site names and long titles no longer stick out of the window.',
      'With the keyboard, you keep your place in the list.',
      'The options open on first install.',
      'The options also say that anime titles are sent to AniList.',
      'Release notes can be read from the options.',
    ],
  },
  { version: '1.2.0', date: '23 December 2026', points: ['Pages built on the DLE template and the Madara theme are recognised by their structure: reading keeps working when a site changes address.', 'The “gh.” logo at the top of the window leads to the other projects.'] },
  { version: '1.1.0', date: '4 December 2026', points: ['Anime get the AniList score of the season shown, with no key; an option turns it off.', 'Anime sites using the Madara theme are read, and the dubbed and subtitled versions of an anime make a single line.'] },
  { version: '1.0.3', date: '3 December 2026', points: ['New icon: a white judge’s gavel on an amber background.'] },
  { version: '1.0.2', date: '3 December 2026', points: ['“Keep on this site” only shows when the badges are for the current visit only.'] },
  { version: '1.0.1', date: '3 December 2026', points: ['A badge’s bubble is never cut off, and you have time to reach its link.', 'The window offers to allow the current site.'] },
  { version: '1.0.0', date: '3 December 2026', points: ['Verdict announces new versions, once a day; an option turns this off.', 'The extension is available in English when the browser is in English.', 'An installation page explains how to start in four steps.'] },
  { version: '0.5.4', date: '3 December 2026', points: ['Badges show better in carousels and on titles repeated on a page.'] },
  { version: '0.5.3', date: '3 December 2026', points: ['Texts no longer show squares in place of some characters.', 'A badge cut off in a carousel moves to the corner of the poster.', '“Ratings by season” is now a real button.'] },
  { version: '0.5.2', date: '3 December 2026', points: ['Verdict offers to reload when the browser keeps an old version.', 'The list can be filtered by all, films or series.', 'Badges are centred under centred titles.'] },
];
