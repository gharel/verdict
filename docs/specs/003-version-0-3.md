# 003 : version 0.3, mode pastilles et permissions par site

- Statut : livrée (3 décembre 2026), lancée sur demande directe de l'utilisateur
- Lot : 0.3 (docs/PLAN.md § 8) ; ADR 0003

## Contexte

Second mode du plan : une pastille colorée posée à côté de chaque titre, sans ouvrir le popup. Il demande de lire la page à chaque visite, donc une autorisation par site, demandée au moment où l'utilisateur active les pastilles.

## Critères d'acceptation

- [ ] Popup : choix « Liste / Pastilles sur la page » pour le site ouvert. « Pastilles » demande l'accès au site (`optional_host_permissions`, `chrome.permissions.request`) ; refusé, le mode reste « Liste ». « Liste » retire l'accès et les pastilles déjà posées.
- [x] Les sites en mode pastilles reçoivent `detection.js` et `pastilles.js` par `chrome.scripting.registerContentScripts`, tenus à jour à chaque changement d'autorisation ou de réglage ; les pastilles apparaissent aussi tout de suite sur l'onglet ouvert.
- [x] Pastille dans un **Shadow DOM fermé**, posée après le titre, ou au coin de l'affiche si son conteneur est déjà positionné ; aucun style global injecté. Au survol ou au focus : titre, année, IMDb (votes), Rotten Tomatoes, Metacritic, lien « Voir sur IMDb ».
- [ ] Pas de pastille pour un film incertain, introuvable ou en erreur.
- [x] Seuls les films visibles (et 200 px autour) sont cherchés (`IntersectionObserver`) ; les ajouts de la page (défilement infini) sont repris par un `MutationObserver` regroupé, qui ignore les pastilles de Verdict.
- [x] **Atténuer** : option qui grise les films sous un seuil (6 par défaut) ; retirée proprement avec les pastilles.
- [x] Options : mode par défaut (Liste ou Pastilles : avec Pastilles, le popup propose d'activer un site nouveau en un clic), atténuer et son seuil, liste des sites en mode pastilles avec « Retirer » (qui retire aussi l'autorisation), option « Pastilles sur tous les sites » (une autorisation large, demandée explicitement ; un site passé en « Liste » en est exclu).
- [ ] Les scripts de page ne parlent au service worker que pour `chercher` et `reglages` ; ils ne voient jamais les clés.

Relecture du 26 décembre 2026 : cases cochées d'après le code et les tests, sans essai dans Brave. Non cochées, car modifiées depuis : autorisation refusée (les pastilles restent pour la visite, 1.0.2) ; aucun film incertain sans pastille (pastille grise « ? » depuis la 0.5.1) ; messages des scripts de page (`textes` s'ajoute à `chercher` et `reglages` ; ils ne voient toujours pas les clés).

## Vérification

Vitest sur jsdom : pose, survol, atténuation, retrait, pas de pastille pour un incertain, pas de boucle avec le `MutationObserver` ; calcul des scripts enregistrés. Parcours Chromium : enregistrement réel des scripts pour une origine accordée et pastilles sur une page servie.

## Hors périmètre

Adaptateurs dédiés et domaines changeants (0.4).

## Notes de livraison

- Pastilles vérifiées dans Chromium sur une page DLE servie localement : enregistrement du script, pose, bulle au survol, retrait quand le site quitte la liste. L'autorisation était pré-accordée (la demande ne se clique pas en headless).
- Un même film cité deux fois (grille et colonne latérale) reçoit une pastille à chaque titre.
- Non vérifié : la demande d'autorisation réelle dans Brave, le comportement sur de très longues pages.
- Correctif après essai dans Brave : le popup se ferme quand la demande d'autorisation s'affiche, ce qui coupait l'activation. Le popup note la demande en attente (`storage.session`) et le service worker la termine sur `permissions.onAdded` (message `activer-pastilles`). Vérifié dans Chromium : pastilles posées dans l'onglet ouvert sans rechargement, ancien domaine remplacé, script enregistré pour les visites suivantes.
- Brave peut garder l'ancien catalogue de textes après « Recharger » (les clés comme `modePastilles` s'affichaient) : popup, options et pastilles relisent `_locales/fr/messages.json` du paquet en secours.
- Deuxième correctif après essai dans Brave (clic sur « Pastilles » sans effet) : au clic, les pastilles sont posées tout de suite sur l'onglet ouvert grâce à `activeTab` (message `afficher-pastilles`), l'onglet du mode se coche aussitôt, et l'autorisation du site ne sert plus qu'aux visites suivantes. Refusée, un message l'explique. Le popup rouvert lit dans l'onglet si les pastilles y sont déjà.
- Les titres non reconnus se déplient en liste, chacun avec son bouton « Repérer ».
