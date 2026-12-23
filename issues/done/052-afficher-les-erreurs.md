# 052 - Afficher les erreurs et les confirmations à l'utilisateur

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

Esprit général du brief : remplacer « papier + Excel » par un outil fiable pour des utilisateurs non techniques.

## État actuel

- La plupart des pages n'affichent rien quand un appel échoue ; certaines ignorent l'erreur volontairement (`/* silent */`).
- Une page dont le chargement échoue ressemble à une page vide, ce qui a masqué le défaut de 012.

## Spécification

- Gestion commune des erreurs dans `apiFetch`, avec message traduit.
- État d'erreur distinct de l'état vide, avec un bouton pour réessayer.
- Confirmation visible après chaque enregistrement ; le formulaire garde sa saisie en cas d'échec.
- Session expirée : retour à la connexion avec une explication.

## Critères d'acceptation

- En coupant l'API, chaque page affiche une erreur compréhensible.
- Aucun enregistrement n'échoue sans message.

## Réalisation (21/12/2026)

- `apiFetch` signale chaque échec, et chaque enregistrement réussi, au composant `ApiFeedback` présent sur tout le tableau de bord. Celui-ci affiche un message traduit : chargement impossible (avec « Réessayer »), enregistrement échoué, informations incorrectes, action interdite, données modifiées entre-temps, pas de connexion.
- Les écrans qui ont leurs propres messages (séance, inscriptions, progression, tolérance, cours) utilisent `quietFetch` pour éviter les doublons.
- En cas d'échec, les formulaires restent ouverts avec leur saisie. Les erreurs déjà affichées ne font plus planter la page.
- Session terminée (401) : retour à la connexion avec « Votre session a expiré ».
- Les silences volontaires (`/* silent */`) ont été retirés.
- Limite : sur les autres pages, l'échec d'un chargement est signalé par un message, mais la page affiche toujours sa liste vide en dessous.
- Tests : `e2e/errors.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
