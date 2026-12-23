# 028 - Centraliser la création et l'envoi des notifications

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- **029** : Envoyer les notifications par email
- **030** : Envoyer les notifications push
- **031** : Exécuter des tâches planifiées
- **032** : Notifier les événements importants
- **035** : Corriger l'alerte après 3 absences consécutives
- **046** : Traiter les demandes d'effacement

## Consigne d'origine

§4.9 : « Canaux disponibles : push et email (paramétrables par utilisateur). »

## État actuel

Une seule notification existe (absences), créée directement dans `src/lib/api-utils.ts`. Les réglages `notifyPush` et `notifyEmail` ne sont lus nulle part.

## Spécification

- Un point d'entrée unique : destinataire, type, paramètres, canaux.
- La notification dans l'application est toujours créée ; push et email dépendent des réglages.
- Enregistrer chaque envoi (en attente, envoyé, échoué), avec nouvelles tentatives et protection contre les doublons.
- Textes traduits dans la langue enregistrée du destinataire.
- Un échec d'envoi ne doit jamais bloquer le pointage ou une autre action.
- Lien vers l'écran concerné et compteur de non-lus à jour.

## Critères d'acceptation

- Les réglages de l'utilisateur sont respectés.
- Le même événement traité deux fois ne crée qu'une notification.

## Réalisation (21/12/2026)

- Point d'entrée unique : `notify()` dans `src/lib/notify.ts`. Il ne lève jamais d'erreur : l'action qui déclenche la notification n'est jamais bloquée.
- Une clé d'événement par notification (`dedupeKey`, unique par destinataire) : le même événement traité deux fois ne crée rien de plus.
- Le texte est stocké sous forme de type et de valeurs, puis traduit à l'affichage dans la langue du lecteur. Un lien « Voir » ouvre l'écran concerné.
- Les réglages email et push sont lus : `emailStatus` et `pushStatus` passent à `PENDING` seulement si la personne le souhaite. L'envoi réel, les nouvelles tentatives et le suivi des échecs viendront avec 029 et 030.
- Compteur de non-lus mis à jour à la lecture et au retour sur l'onglet.
- Supprimer un compte supprime ses notifications (nécessaire pour qu'une famille refusée puisse se réinscrire).
- Tests : `tests/api/notifications.test.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
