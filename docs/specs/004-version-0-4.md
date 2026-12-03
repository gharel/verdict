# 004 : version 0.4, adaptateurs dédiés et domaines changeants

- Statut : livrée (3 décembre 2026), lancée sur demande directe de l'utilisateur
- Lot : 0.4 (docs/PLAN.md § 3 et § 8)

## Contexte

La détection générique rate les sites dont les titres n'ont pas d'année, ou les place mal. Un adaptateur par site sait où sont le titre, l'année et l'affiche. Flemmix et Wiflix changent souvent d'extension de domaine.

## Critères d'acceptation

- [ ] Un adaptateur se reconnaît par la **clé du site** : le nom de domaine sans `www`, sans extension ni suffixe (`flemmix.co`, `flemmix.cc` → `flemmix` ; `wiflix-pro.net` → `wiflix` ; `amazon.co.uk` → `amazon`). Jamais de domaine complet écrit en dur.
- [ ] Adaptateurs : Netflix, Allociné, Prime Video (et Amazon), Disney+, SensCritique, Canal+, Letterboxd, Flemmix, Wiflix. Chacun renvoie titre, année si la page la donne, élément du titre et carte de l'affiche. Un adaptateur qui ne trouve rien ou qui plante laisse la place à la détection générique, sans erreur visible.
- [ ] **Domaine changé** : sur un domaine dont la clé de site a déjà des pastilles ailleurs (`flemmix.cc` après `flemmix.co`), le popup propose « Activer les pastilles sur ce domaine » ; accepté, l'ancien domaine est retiré de la liste et son autorisation rendue.

## Vérification

Vitest : clés de site, chaque adaptateur sur une page de test reproduisant la structure relevée le 3 décembre 2026 (Allociné, Flemmix, Netflix déconnecté) ou documentée (les autres), adaptateur en panne.

**Limite assumée** : Netflix connecté, Prime Video, Disney+ et Canal+ demandent un compte, SensCritique et Letterboxd refusent les robots. Leurs sélecteurs n'ont pas pu être vérifiés sur les vraies pages : ils doivent être contrôlés à la main dans Brave et corrigés au premier écart.

## Hors périmètre

Séries (0.5).

## Notes de livraison

- Adaptateurs testés sur des structures relevées (Flemmix, Allociné, Netflix public) ou documentées (Netflix connecté, Letterboxd). Prime Video, Disney+, Canal+, SensCritique : sélecteurs non vérifiés sur le site réel ; en cas d'échec, retour à la détection générique.
- Domaines changeants : `flemmix.co`, `flemmix.lol`, `wiflix-pro.net` reconnus par le nom du site (tests).
