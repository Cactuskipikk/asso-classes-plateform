# 030 - Envoyer les notifications push

**Priorité :** P3 - Basse  
**Taille :** L  
**Questions liées :** Q2 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **028** : Centraliser la création et l'envoi des notifications
- **051** : Fournir l'accès mobile iOS et Android

**Débloque :**
- Aucune

## Consigne d'origine

§4.9 : canal push paramétrable. §2 : l'élève reçoit « des rappels avant le cours ».

## État actuel

Le réglage existe, mais aucun envoi ni enregistrement d'appareil.

## Spécification

- Technique à choisir avec 051 : Web Push pour un site installable, services Apple et Google pour une application native.
- Demander l'autorisation après une explication, jamais au premier chargement.
- Gérer plusieurs appareils par utilisateur et retirer ceux qui ne répondent plus.
- Ne pas afficher de détail sensible sur l'écran verrouillé.

## Critères d'acceptation

- Notification reçue sur un iPhone et un Android réels, application fermée.
- Désactiver le réglage arrête les envois.

## Remarques

**Bloquée par Q2**, à travers 051.

## Débloquée (22/12/2026)

Réponse à Q2 (site installable, 051) dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

Réponse à Q2 : site installable (051), donc Web Push, sans application native.

- Bibliothèque `web-push` (signature VAPID, chiffrement des messages). Clés dans `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Sans clés, le push est désactivé et n'apparaît pas. Procédure dans DEPLOYMENT.md, section « 4 quater », et `.env.example`.
- Appareils : modèle `PushDevice` (adresse du service push, clés, libellé « iPhone » ou « Android », échecs), migration `20261222220000_push_devices`. Une personne peut avoir plusieurs appareils. Un navigateur ne sert qu'à une personne à la fois : sur un téléphone partagé, il suit celle qui l'a activé en dernier.
- Envoi : chaque nouvelle notification part aussitôt vers tous les appareils de son destinataire, si l'interrupteur « Notifications push » est allumé (`pushStatus` passe à SENT, SKIPPED ou FAILED). Pas de nouvel essai : un push en retard ne sert à rien, la notification reste dans l'application et part par email si la personne l'a choisi.
- Un appareil que le service push déclare disparu (404 ou 410) est retiré, de même après 5 échecs de suite. Les appareils sont aussi supprimés à l'effacement ou à l'anonymisation d'un compte.
- Écran verrouillé : seuls les types pratiques montrent leur texte (cours annulé, rappel de cours, remplaçant, inscription acceptée, réinscription ouverte, 70 cours). Les autres affichent « Nouveau message de l'école / Ouvrez l'application pour le lire. » : aucune absence, aucun impayé, aucun nom d'enfant. Textes dans la langue de la personne.
- Service worker (`public/sw.js`) : affiche la notification, et un appui ouvre la bonne page dans l'application.
- Paramètres > Notifications : sous l'interrupteur push, un panneau explique d'abord ce que l'on recevra. L'autorisation n'est demandée qu'au clic sur « Activer sur cet appareil », jamais au chargement. Ensuite : « Envoyer un essai » et « Désactiver sur cet appareil ». Le panneau signale aussi les autres appareils actifs, un refus dans les réglages du navigateur, et sur iPhone la nécessité d'installer l'application d'abord (avec un lien vers les étapes).
- Routes : `GET /api/push`, `POST`/`DELETE /api/push/devices`, `POST /api/push/test`. Textes `push.*` en 5 langues.
- Tests : `tests/api/push.test.ts` (https obligatoire, appareil partagé, envoi unique, rien de personnel sur l'écran verrouillé, langue, interrupteur coupé, appareil disparu, 5 échecs, essai) et `e2e/push.spec.ts` (activation après explication, essai, désactivation ; le navigateur de test n'ayant pas de service push, l'abonnement y est simulé).

Reste, hors du code : générer les clés de production, puis vérifier la réception sur un iPhone (iOS 16.4 ou plus, application installée) et sur un Android réels, application fermée. C'est le critère d'acceptation, il ne peut pas être testé ici.

À noter : se déconnecter ne désactive pas le push du téléphone. Sur un appareil partagé, il faut cliquer « Désactiver sur cet appareil ».

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
