# 048 - Chiffrer les données personnelles au repos

**Priorité :** P1 - Haute  
**Taille :** M  
**Questions liées :** Q1 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- Aucune

## Consigne d'origine

§7.1 : « HTTPS/TLS » en transit, et « les données sensibles (mots de passe, données personnelles) sont chiffrées dans la base de données ».

## État actuel

Les mots de passe sont hachés avec bcrypt. Les autres données sont en clair pour l'application ; le chiffrement éventuel de l'hébergeur est inconnu.

## Spécification

À préciser après Q1. Proposition :
- Vérifier et documenter le chiffrement du stockage et des sauvegardes par l'hébergeur, et imposer TLS vers la base.
- Évaluer le chiffrement de certains champs par l'application (téléphone, date de naissance), qui complique recherche et tri.
- Gérer les clés hors du dépôt et prévoir leur renouvellement.

## Critères d'acceptation

- Le niveau de protection choisi est documenté et vérifié en production.

## Remarques

**Bloquée par Q1** (hébergement).

## Remarque (22/12/2026)

Hébergeur pas encore choisi. Critères et étapes : [DEPLOYMENT.md](../../implementation/DEPLOYMENT.md), section 1.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
