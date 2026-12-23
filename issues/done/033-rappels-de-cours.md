# 033 - Envoyer les rappels de cours à J-1 ou J-2

**Priorité :** P3 - Basse  
**Taille :** M

## Dépendances

**Dépend de :**
- **017** : Générer les séances de l'année scolaire
- **031** : Exécuter des tâches planifiées

**Débloque :**
- Aucune

## Consigne d'origine

§4.9 : « Rappel de cours à J-1 ou J-2 (configurable) pour inciter l'élève à réviser. »

## État actuel

Rien n'est envoyé. Le « rappel du prochain cours » affiché à l'élève ne montre que les cours du jour même.

## Spécification

- Réglage par utilisateur : J-1, J-2 ou aucun ; J-1 par défaut.
- Contenu : cours, date, heure, salle et devoirs à préparer.
- Ne rien envoyer pour une séance annulée ou une période de fermeture.
- Afficher le vrai prochain cours sur le tableau de bord élève.

## Critères d'acceptation

- Un rappel par élève et par séance, au bon jour.
- Une séance annulée avant l'envoi n'en produit pas.

## Remarque (22/12/2026)

Le mécanisme des tâches quotidiennes existe (031) : ajouter la tâche dans `JOBS` ([jobs.ts](../../implementation/src/lib/jobs.ts)), avec une clé de notification qui évite les doublons.

## Réalisation (22/12/2026)

- Réglage par utilisateur dans « Réglages > Notifications », pour les élèves et les parents : « La veille » (par défaut), « Deux jours avant » ou « Aucun rappel » (`User.courseReminderDays`, migration `20261222150000_course_reminders`).
- Tâche quotidienne `course-reminders` (`src/lib/course-reminders.ts`) : pour les séances à J+1 et J+2, non annulées, hors période de fermeture, de l'année active, chaque élève du cours (cours collectifs compris) et son parent reçoivent `COURSE_REMINDER` selon leur propre réglage. Contenu : prénom de l'élève, cours, date, heure, salle et devoirs donnés à la séance précédente. Une seule notification par personne, élève et séance (clé `course-reminder:{séance}:{élève}`) ; un parent de deux enfants reçoit un rappel pour chacun.
- Pas d'envoi en retard : un jour manqué par le planificateur n'envoie rien (un rappel tardif n'a pas d'intérêt). Noté dans DEPLOYMENT.md.
- Tableau de bord élève : la carte « Prochain cours », en tête, montre la vraie prochaine séance (aujourd'hui si le cours n'est pas fini, sinon les jours suivants), avec ses devoirs à préparer. Elle remplace le « rappel » qui ne montrait que les cours du jour.
- Au passage (défaut des issues 037, 026 et 027) : les notifications `DECISION_REVIEW_DUE`, `REENROLLMENT_*` et `COURSE_GOAL_REACHED` s'affichaient sans titre ni texte, car l'écran ne traduisait qu'une liste figée de types. La liste est maintenant unique (`src/lib/notification-types.ts`), partagée par `notify` et l'écran, et un test vérifie que chaque type a son texte dans les 5 langues.
- Tests : `tests/api/course-reminders.test.ts` (8 cas : J-1 une seule fois, J-2 et aucun, devoirs, séance annulée, fermeture, retard, cours collectif, réglage, prochain cours), `tests/unit/notification-text.test.ts`, `e2e/course-reminders.spec.ts`. Tests des tâches mis à 4 tâches. 228 tests API et unitaires, 27 de bout en bout.

Non fait : le jeu de démo ne planifie pas les séances futures, donc « Prochain cours » y est vide tant que les séances n'ont pas été générées (créer ou modifier un cours le fait).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
