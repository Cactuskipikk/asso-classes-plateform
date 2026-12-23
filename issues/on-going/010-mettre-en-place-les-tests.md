# 010 - Mettre en place les tests et la vérification automatique

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **009** : Traiter les vulnérabilités des dépendances

## Consigne d'origine

`bmad/code.md`, phase DELIVER : « exécute les tests unitaires ou des commandes de vérification de syntaxe/compilation ».

## État actuel

Aucun test, aucune configuration ESLint, aucune intégration continue.

## Spécification

- Installer un outil de test et une base PostgreSQL de test séparée, avec un garde-fou qui refuse toute autre base.
- Couvrir en priorité : droits par rôle, retards, absences consécutives, salles, paiements.
- Ajouter quelques parcours en navigateur : connexion des 4 rôles et séance complète d'un professeur.
- Configurer ESLint et une vérification GitHub à chaque pull request : types, lint, tests, build.

## Critères d'acceptation

- Une commande documentée lance tous les tests sur un poste neuf.
- Une pull request avec un test en échec est signalée en rouge.

## Avancement (21/12/2026)

- En place : Vitest, Playwright, ESLint et `.github/workflows/ci.yml`. Commande unique : `npm run test:all`, décrite dans le README du projet.
- Les tests refusent toute base qui n'est pas locale ou dont le nom ne finit pas par `_test`.
- **Reste à faire :** vérifier la première exécution sur GitHub après envoi du code. Les parcours en navigateur, dont la séance complète d'un professeur, sont en place.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
