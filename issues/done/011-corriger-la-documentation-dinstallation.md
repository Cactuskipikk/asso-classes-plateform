# 011 - Corriger la documentation d'installation

**Priorité :** P3 - Basse  
**Taille :** S

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- Aucune

## Consigne d'origine

`bmad/code.md` : fournir « les instructions exactes pour lancer et tester l'application ».

## État actuel

- Installation PostgreSQL, tests et déploiement ont été documentés avec 003 et 010.
- Il présente comme terminées des fonctions absentes ou partielles (archivage, remplacements, cours collectifs).
- `.env` contient une variable `DIRECT_URL` absente de `.env.example` et inutilisée par le schéma.

## Spécification

- Décrire l'installation réelle avec PostgreSQL, les migrations, les données de test et les tests.
- Aligner `.env.example` sur les variables utilisées.
- Remplacer la liste de fonctions « implémentées » par un renvoi vers ce dossier d'issues.

## Critères d'acceptation

- Une personne extérieure lance l'application en suivant uniquement le README.

## Réalisation (22/12/2026)

- README : installation pas à pas (prérequis, `npm ci`, `npx prisma generate`, base locale, `.env`, `db:setup`, `dev`), tableau des variables d'environnement, tests (base `_test` obligatoire), commandes utiles (`db:create-admin`, `jobs:daily`), arborescence complétée (`tests/`, `e2e/`, `scripts/`).
- La liste de fonctions « implémentées » est remplacée par un renvoi vers le brief et le dossier `issues/`.
- `.env.example` : uniquement les variables lues par le code ; exemple local au lieu de Vercel. `DIRECT_URL` n'est utilisée nulle part : à retirer du `.env` local.
- npm 12 ne lance plus les scripts d'installation par défaut : le client Prisma n'était plus généré après `npm ci`. Ajout de `npx prisma generate` dans le README et dans `npm run db:setup`.
- Vérifié : copie neuve, installation en suivant uniquement le README, base locale jetable, connexion admin et tableau de bord fonctionnels.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
