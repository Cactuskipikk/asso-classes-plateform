# 027 - Finaliser le compteur et la récompense des 70 cours

**Priorité :** P3 - Basse  
**Taille :** S  
**Questions liées :** Q8 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro

**Débloque :**
- Aucune

## Consigne d'origine

§4.7 : « Objectif : 70 cours → récompense » et « Affichage du nombre de cours restants avant la récompense ». §10 : récompense identique pour tous.

## État actuel

Le compteur s'affiche en « x/70 » sous le libellé « cours restants », sans donner le nombre restant. Rien ne se passe à 70, et la barre peut dépasser 100 %.

## Spécification

- Afficher clairement cours suivis et cours restants, avec un maximum à 100 %.
- À 70 : message de félicitations pour l'élève et le parent, et liste des élèves à récompenser pour l'admin.
- L'admin peut marquer la récompense comme remise, une fois par an.
- Présent ou en retard compte ; absent ou séance annulée ne compte pas.

## Critères d'acceptation

- 69, 70 et 71 cours affichent respectivement 1 restant, objectif atteint, objectif atteint.

## Remarques

Q8 peut préciser la nature de la récompense. Hypothèse : elle est remise à la main par l'admin.

## Réalisation (22/12/2026)

- Le compteur est calculé par le serveur : présent ou en retard, dans une séance non annulée, dans l'année affichée (`countedCoursesIn` dans `src/lib/course-goal.ts`). Les API élèves renvoient `coursesAttended` et `rewardGivenAt` au lieu de la liste brute des présences.
- Affichage commun (`src/components/dashboard/course-goal.tsx`) dans le tableau de bord parent et élève, « Mes enfants » et la fiche d'un enfant : « N cours suivis », « Encore N cours avant la récompense » ou « Objectif atteint », barre plafonnée à 100 %. Le badge affiche au plus 70/70.
- À 70 : notification `COURSE_GOAL_REACHED` à l'élève et au parent, une seule fois par année (une correction en dessous de 70 n'en renvoie pas), et message de félicitations sur le compteur.
- Admin : carte « Récompenses des 70 cours » sur le tableau de bord, affichée dès qu'un élève atteint l'objectif. « Marquer comme remise » (une fois par élève et par an, modèle `CourseReward`), « Annuler la remise » après confirmation en cas d'erreur. Elle est ensuite visible pour la famille (« Récompense remise le … »).
- Hypothèse Q8 retenue : récompense identique, remise à la main. Les cours collectifs comptent.
- Migration `20261222140000_course_rewards`.
- Tests : `tests/unit/course-goal.test.ts` (69, 70, 71), `tests/api/course-goal.test.ts` (séances annulées et absences exclues, notification unique, accès admin, remise unique, annulation), `e2e/course-goal.spec.ts`. 218 tests API et unitaires, 26 de bout en bout.
- Au passage : `e2e/session.spec.ts` n'attend plus la fin du chargement d'une page qui redirige déjà (échec intermittent).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
