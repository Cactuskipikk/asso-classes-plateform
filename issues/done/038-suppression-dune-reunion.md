# 038 - Corriger la suppression d'une réunion

**Priorité :** P3 - Basse  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§4.10 : gestion des réunions de bureau.

## État actuel

`DELETE /api/meetings/[id]` renvoie une erreur 500 si la réunion contient des décisions ou des présences (confirmé). Aucun bouton ne l'utilise aujourd'hui.

## Spécification

- Réunion vide : suppression autorisée après confirmation.
- Réunion avec décisions : refus avec un message clair, pour préserver le suivi.
- Supprimer les présences avec la réunion, dans une transaction.

## Critères d'acceptation

- Plus aucune erreur 500 ; le refus explique pourquoi.

## Réalisation (22/12/2026)

- `DELETE /api/meetings/[id]` : une réunion qui a des décisions est refusée (409 `in_use` avec le nombre de décisions, message « Impossible : encore utilisé par 1 décision. »), pour garder leur suivi à 3 mois (037). Une réunion sans décision est supprimée avec ses présences, dans une transaction. Plus d'erreur 500.
- Page Réunions : bouton « Supprimer la réunion » sur la réunion ouverte, affiché seulement si elle n'a aucune décision, avec confirmation.
- Tests : 2 cas dans `tests/api/decisions.test.ts` (refus avec décisions ; suppression avec présences, réservée à l'admin), un test dans `e2e/decisions.spec.ts`. 230 tests API et unitaires, 28 de bout en bout.

Remarque : les dates des réunions sont formatées sans la langue de l'utilisateur (`format(..., "PPP")` en anglais). Défaut antérieur, à reprendre avec 044.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
