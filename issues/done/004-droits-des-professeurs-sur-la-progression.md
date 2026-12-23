# 004 - Limiter la modification de la progression aux élèves du professeur

**Priorité :** P0 - Critique  
**Taille :** S

## Dépendances

**Dépend de :**
- **002** : Limiter chaque rôle aux données qui le concernent

**Débloque :**
- Aucune

## Consigne d'origine

§2 : le professeur évalue « le niveau de l'élève » et gère « la liste d'apprentissage par cœur ». §4.4 : le remplaçant a les mêmes droits lorsqu'il est affecté à un cours.

## État actuel

`POST /api/progress` et `PUT /api/progress/[id]` acceptent tout professeur pour tout élève. Vérifié : un professeur sans aucune classe a pu ajouter un élément.

## Spécification

- Autoriser un professeur seulement si l'élève est dans une de ses classes, ou dans une séance où il est remplaçant.
- Réutiliser les règles centralisées de 002.
- Vérifier aussi que chaque élève pointé dans `POST /api/attendance` est concerné par la séance.

## Critères d'acceptation

- Professeur étranger à l'élève : 403.
- Titulaire, remplaçant affecté et admin : accès autorisé.

## Réalisation (21/12/2026)

- `POST /api/progress` et `PUT /api/progress/[id]` refusent (403) un professeur étranger à l'élève, avec les règles de `src/lib/access.ts`.
- `POST /api/attendance` refuse les élèves qui n'appartiennent pas à la séance. Un pointage existant reste corrigeable si l'élève a changé de classe.
- Tests : `tests/api/teaching.test.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
