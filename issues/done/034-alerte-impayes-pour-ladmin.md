# 034 - Alerter l'admin des impayés de 2 mois

**Priorité :** P2 - Normale  
**Taille :** S

## Dépendances

**Dépend de :**
- **022** : Rattacher un tarif à chaque élève et fiabiliser les impayés
- **031** : Exécuter des tâches planifiées

**Débloque :**
- Aucune

## Consigne d'origine

§4.8 : « Alerte automatique envoyée à l'admin après 2 mois d'impayé (liste de relance). »

## État actuel

La liste s'affiche sur le tableau de bord, mais rien n'est envoyé.

## Spécification

- Contrôle quotidien basé sur le calcul unique de 022.
- Une alerte quand un élève franchit le seuil, regroupée en un seul message par admin.
- Lien vers la liste de relance avec les coordonnées des parents.

## Critères d'acceptation

- Pas de répétition quotidienne pour le même impayé.
- Un règlement retire l'élève de la liste.

## Remarque (22/12/2026)

Le mécanisme des tâches quotidiennes existe (031) : ajouter la tâche dans `JOBS` ([jobs.ts](../../implementation/src/lib/jobs.ts)), avec une clé de notification qui évite les doublons.

## Réalisation (22/12/2026)

- Tâche quotidienne `unpaid-fees` (`checkUnpaidFees` dans `src/lib/fees.ts`), sur le calcul unique de 022.
- Un seul message par jour et par admin (`UNPAID_FEES`, clé `unpaid-fees:{jour}`) pour les élèves qui viennent de passer en retard, avec leurs noms et un lien vers la liste de relance (`/dashboard/payments#relance`, contacts des parents).
- Pas de répétition : la dette signalée est retenue (`StudentFee.alertedFor`, mois de la plus ancienne période impayée). Un règlement retire l'élève de la liste ; une nouvelle dette plus tard est signalée à nouveau.
- Textes en 5 langues (`notifications.types.UNPAID_FEES`, `jobs.names.unpaid-fees`). DEPLOYMENT.md à jour.
- Tests dans `tests/api/fees.test.ts` (« the daily alert ») et `tests/api/jobs.test.ts` (6 tâches).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
