# 057 - Contrôler la base en ligne et désactiver les comptes de test

**Priorité :** P0 - Critique  
**Taille :** S  
**Questions liées :** Q1 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- Aucune

## Consigne d'origine

§7.1 : sécurité des données. Suite de l'issue 003.

## État actuel

Avant 003, chaque build recréait les comptes `*@mustafa.edu`, dont un admin, avec les mots de passe publiés dans le README. Si l'application a été déployée, ces comptes existent probablement en ligne. Aucune base distante n'a été consultée.

## Spécification

- Sauvegarder la base avant toute action.
- La marquer comme base de référence, puis appliquer les migrations (voir « Déploiement » dans le README du projet).
- Créer un vrai compte admin, puis désactiver les comptes `*@mustafa.edu`, avec l'accord du responsable.
- Vérifier quelle année scolaire est active : le seed réactivait 2024-2025.

## Critères d'acceptation

- Aucun compte de test ne permet de se connecter en ligne.
- Un vrai admin peut se connecter et aucune donnée réelle n'a été perdue.

## Remarques

**Bloquée par Q1** : l'hébergement et la présence de vraies données sont inconnus.

## Clôture (21/12/2026)

Sans objet : l'application n'a jamais été déployée et la base configurée est locale. Aucun compte de test n'est donc en ligne. Au premier déploiement, suivre le README du projet : migrations, puis `npm run db:create-admin`, sans lancer le seed.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
