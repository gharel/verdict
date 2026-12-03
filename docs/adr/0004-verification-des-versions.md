# ADR 0004 : vérification des nouvelles versions

- Statut : accepté le 3 décembre 2026
- Contexte : ADR 0003, spec 006

## Contexte

Distribué en zip et chargé « non empaqueté », Verdict ne se met jamais à jour seul. Sans avis, l'utilisateur garde une ancienne version sans le savoir.

## Décision

- Permission `alarms` et accès réseau à `https://api.github.com/*`.
- Le service worker lit `repos/gharel/verdict/releases/latest` **au plus une fois par 24 h**, sans clé ni cookie, sans aucune autre donnée envoyée. Brouillons et pré-versions ignorés.
- Une version plus récente est signalée par un bandeau dans les options et une ligne au pied du popup, avec un lien vers la page d'installation. Aucun téléchargement automatique.
- Interrupteur « Vérifier les nouvelles versions » dans les options, activé par défaut ; désactivé, aucune requête vers GitHub.

## Conséquences

- Brave annonce à l'installation l'accès à `api.github.com`.
- Échec réseau ou quota GitHub (60 requêtes par heure et par adresse) : silence, nouvel essai le lendemain.
