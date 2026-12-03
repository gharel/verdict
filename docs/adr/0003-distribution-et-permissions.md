# ADR 0003 : distribution par zip et permissions par site

- Statut : accepté le 3 décembre 2026
- Contexte : `docs/PLAN.md` § 6 et § 7

## Contexte

L'utilisateur ne veut pas publier sur le Chrome Web Store. L'extension doit pourtant pouvoir lire n'importe quelle page, ce qui demanderait la permission la plus large (« lire et modifier toutes vos données sur tous les sites »). Certains sites visés (Flemmix, Wiflix) changent souvent d'extension de domaine.

## Décision

- **Zip seulement**, attaché à chaque Release GitHub et proposé par la page d'installation (`site/`). Installation par « Charger l'extension non empaquetée ». Pas de mise à jour automatique : l'extension interroge l'API GitHub une fois par jour et signale une nouvelle version dans les options.
- **Mode liste avec `activeTab`** : le script n'est injecté qu'au clic sur l'icône (ou au raccourci), sans permission large.
- **Mode pastille site par site** : `optional_host_permissions`, demandée au moment où l'utilisateur active les pastilles sur un site ; scripts de contenu enregistrés par `chrome.scripting.registerContentScripts` pour les seuls domaines accordés.
- **Domaines changeants** : un adaptateur se reconnaît par le nom du site sans extension ; sur un nouveau domaine, le popup propose d'y activer les pastilles en un clic. L'option « tous les sites » existe, demandée explicitement.

## Conséquences

- Brave affiche l'avertissement « extensions en mode développeur » au démarrage ; la page d'installation le dit.
- Retirer un site retire aussi sa permission (`chrome.permissions.remove`).
