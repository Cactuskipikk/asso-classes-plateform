# 047 - Supprimer les archives après 3 ans

**Priorité :** P3 - Basse  
**Taille :** M

## Dépendances

**Dépend de :**
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro
- **031** : Exécuter des tâches planifiées
- **046** : Traiter les demandes d'effacement

**Débloque :**
- Aucune

## Consigne d'origine

§7.2 : « Les données archivées sont conservées 3 ans, puis supprimées automatiquement. »

## État actuel

Aucune suppression automatique.

## Spécification

- Tâche planifiée qui repère les années closes depuis plus de 3 ans.
- Prévenir l'admin 30 jours avant, avec un résumé et la possibilité d'exporter.
- Supprimer les données nominatives selon les règles de 046.
- Prévoir une simulation sans suppression.

## Critères d'acceptation

- 2 ans et 364 jours : conservé. Au-delà de 3 ans : supprimé.
- Un élève toujours inscrit garde son compte et ses données récentes.

## Remarques

Point de départ retenu : la date de clôture de l'année.

## Remarque (22/12/2026)

Les paiements sont des pièces comptables gardées 10 ans avec les noms (Q14) : la suppression après 3 ans doit les épargner, ou figer leurs noms comme le fait l'effacement (046).

## Remarque (22/12/2026)

Le mécanisme des tâches quotidiennes existe (031) : ajouter la tâche dans `JOBS` ([jobs.ts](../../implementation/src/lib/jobs.ts)), avec une clé de notification qui évite les doublons.

## Réalisation (22/12/2026)

Choix (Q16) : anonymiser, pas tout supprimer.

- Échéance : jour de clôture de l'année + 3 ans (`retentionDay`, une clôture le 29 février va jusqu'au 1er mars). À 2 ans et 364 jours, rien ne change.
- Tâche quotidienne `archive-retention` (`src/lib/retention.ts`) : 30 jours avant, l'administration reçoit `ARCHIVE_PURGE_SOON` (une fois), avec un renvoi vers Rapports pour exporter. Le jour venu, l'année est anonymisée puis marquée (`SchoolYear.purgedAt`, migration `20261222160000_archive_retention`) et l'administration reçoit `ARCHIVE_PURGED`. Une seconde exécution ne fait rien.
- Anonymisés comme dans 046 (code commun `studentAnonymisation` dans `src/lib/erasure.ts`) : les élèves de l'année sans aucun lien avec une année encore conservée (classe, historique, présences, paiements, progression, réinscription). Un élève encore inscrit, ou revenu depuis, garde tout. Leurs parents sont anonymisés seulement si aucun autre enfant ne reste et s'ils n'ont pas de droits d'administration.
- Présences et historique restent, sans nom : les totaux des anciennes années ne changent pas. Paiements gardés, noms de l'enfant et du payeur figés.
- Textes libres de l'année vidés : contenus, devoirs et motifs d'annulation des séances, notes des réunions ; objectifs de progression supprimés.
- Simulation : `GET /api/school-years/[id]/retention` (admin) renvoie les nombres sans rien changer. Dans Réglages, chaque année close affiche « Anonymisation prévue le … » (ou « Anonymisée le … ») et un lien « Simuler ». La fenêtre de clôture d'année l'annonce aussi.
- Tests : `tests/api/retention.test.ts` (6 cas : échéance, avertissement unique, simulation sans effet, 2 ans 364 jours conservé, anonymisation avec élève inscrit et parent gardés, élève revenu épargné). Tests des tâches passés à 5 tâches. 249 tests API et unitaires, 30 de bout en bout.

Non fait : les professeurs partis ne sont pas anonymisés (hors du périmètre de Q16). Pas de test de bout en bout de l'affichage dans Réglages : le jeu de démo n'a pas d'année close.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
