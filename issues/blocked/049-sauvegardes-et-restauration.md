# 049 - Mettre en place les sauvegardes et tester la restauration

**Priorité :** P0 - Critique  
**Taille :** M  
**Questions liées :** Q1 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§7.3 : sauvegarde quotidienne, 30 jours glissants, autre région, test annuel, RPO 24 h, RTO 4 h.

## État actuel

Rien dans le dépôt. L'application n'est pas encore déployée (réponse à Q1).

## Spécification

- Utiliser d'abord les sauvegardes de l'hébergeur si elles respectent le brief, sinon les compléter.
- Copie chiffrée dans une autre région de l'Union européenne.
- Alerte si la sauvegarde du jour manque.
- Procédure de restauration écrite pour quelqu'un qui ne connaît pas le projet.
- Toujours tester sur une base séparée.

## Critères d'acceptation

- Une restauration complète a été réalisée en moins de 4 h et consignée.
- Les sauvegardes de plus de 30 jours sont supprimées.

## Remarques

**Bloquée par Q1** : hébergeur à choisir. À terminer avant d'accueillir de vraies familles.

## Remarque (22/12/2026)

Hébergeur pas encore choisi. Critères et étapes : [DEPLOYMENT.md](../../implementation/DEPLOYMENT.md), section 1.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
