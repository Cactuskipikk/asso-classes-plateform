# 003 - Séparer déploiement, migrations et données de test

**Priorité :** P0 - Critique  
**Taille :** M  
**Questions liées :** Q1 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **057** : Contrôler la base en ligne et désactiver les comptes de test
- **006** : Limiter les tentatives de connexion et d'inscription
- **007** : Mettre les inscriptions en attente et les enregistrer en une fois
- **011** : Corriger la documentation d'installation
- **017** : Générer les séances de l'année scolaire
- **018** : Rendre les cours collectifs réellement collectifs
- **020** : Définir et afficher le niveau de l'élève
- **022** : Rattacher un tarif à chaque élève et fiabiliser les impayés
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro
- **028** : Centraliser la création et l'envoi des notifications
- **036** : Gérer les vrais membres du bureau
- **041** : Permettre plusieurs administrateurs
- **046** : Traiter les demandes d'effacement
- **048** : Chiffrer les données personnelles au repos

## Consigne d'origine

§7.3 : sauvegarde et RPO de 24 h, donc aucune perte de données au déploiement. `bmad/code.md` : projet « immédiatement exécutable ».

## État actuel

- Le script `build` exécute `prisma db push --accept-data-loss`, puis le seed (`package.json`).
- Chaque déploiement peut donc supprimer des colonnes, et recrée `admin@mustafa.edu` avec le mot de passe publié dans le README. Le seed réactive aussi l'année 2024-2025.
- Il n'existe aucun dossier de migrations.

## Spécification

- `build` ne fait plus que `prisma generate && next build`.
- Créer une migration initiale et déployer avec `prisma migrate deploy`. Si une base existe déjà, la marquer comme base de référence (`migrate resolve`) après sauvegarde.
- Le seed refuse de tourner en production.
- Prévoir une commande de création du premier admin avec un mot de passe fourni, jamais codé en dur.
- Désactiver les comptes `*@mustafa.edu` si une base en ligne les contient. Demander confirmation au responsable avant toute action sur cette base.

## Critères d'acceptation

- Deux builds successifs ne modifient aucune donnée.
- Une base vide s'installe uniquement par les migrations.
- Aucun compte de test n'existe en production.

## Remarques

Voir Q1 dans QUESTIONS.md : la réponse décide de la marche à suivre pour une base existante, mais le travail peut commencer.

## Réalisation (21/12/2026)

- `npm run build` ne touche plus à la base. Déploiement du schéma : `npm run db:deploy`.
- Migration initiale créée, testée sur une base vide et sur une base existante marquée comme référence.
- Le seed refuse toute base distante ou de production.
- Premier admin : `npm run db:create-admin`, sans mot de passe dans le code.
- Le contrôle de la base en ligne fait l'objet de l'issue 057.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
