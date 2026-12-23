# 059 - Ne compter que les cours de la classe pour les 70 cours

**Priorité :** P3 - Basse  
**Taille :** S  
**Questions liées :** Q8 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **027** : Compteur des 70 cours

**Débloque :**
- Aucune

## Consigne d'origine

Réponse à Q8 (22/12/2026) : la récompense reste remise en main propre et cochée par l'admin, mais les cours collectifs ne comptent pas pour les 70.

## État actuel

`countedCoursesIn` (`src/lib/course-goal.ts`) compte toutes les présences de l'année, cours collectifs compris.

## Spécification

- Ne compter que les séances des cours de la classe (`isCollective: false`), présentes ou en retard, séance non annulée.
- Le même calcul partout : liste des élèves, fiche, tableau de bord, notification `COURSE_GOAL_REACHED`, liste des récompenses.
- Une récompense déjà remise reste remise.

## Critères d'acceptation

- Un élève avec 69 cours de classe et 5 cours collectifs n'a pas atteint l'objectif ; au 70e cours de classe, il est prévenu une fois.

## Réalisation (22/12/2026)

- `countedCoursesIn` (`src/lib/course-goal.ts`) ne retient plus que les cours de classe (`isCollective: false`). C'est le seul calcul : liste des élèves, fiche, accueil du parent et de l'élève, notification `COURSE_GOAL_REACHED`, liste des récompenses et contrôle avant de cocher une remise s'en servent tous.
- Sous la barre du compteur, une ligne précise : « Seuls les cours de la classe comptent, pas les cours collectifs. » (5 langues, `courseGoal.classCoursesOnly`). Elle disparaît une fois l'objectif atteint.
- Une récompense déjà cochée reste cochée. Une notification déjà envoyée n'est pas retirée.
- Tests : `tests/api/course-goal.test.ts`, avec 68 cours de classe, 5 collectifs, puis un 69e de classe : pas d'objectif, aucune notification, liste des récompenses vide. Au 70e, un seul envoi. `tests/api/collective.test.ts` mis à jour : un cours collectif ne compte plus.

Attention, sur la vraie base : un élève qui n'atteignait 70 que grâce aux cours collectifs voit son compteur baisser. S'il était déjà dans la liste des récompenses sans l'avoir reçue, il en sort.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
