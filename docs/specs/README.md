# Specs

Une fonctionnalité = une spec courte, validée par l’utilisateur avant les tests et le code. Nom : `NNN-nom-court.md` (`001-squelette.md`, `002-mode-liste.md`…), un lot du plan par spec.

## Modèle

```markdown
# NNN : titre

- Statut : proposée | validée | en cours | livrée (date)
- Lot : N (docs/PLAN.md § 8)

## Contexte

Pourquoi, pour qui, en deux ou trois phrases.

## Critères d’acceptation

- [ ] Vérifiable par un test ou une manipulation décrite (entrée, action, résultat attendu).
- [ ] …

## Vérification

Tests automatiques prévus (cœur, interface) et vérifications manuelles (chargement dans Brave, pages de test, lecteur d’écran).

## Hors périmètre

Ce qui n’est volontairement pas fait ici.

## Notes de livraison

Choix faits en route, mesures (requêtes, temps de détection), ce qui n’a pas pu être vérifié.
```
