# 044 - Compléter les traductions et l'affichage par langue

**Priorité :** P3 - Basse  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§6 : « Français, anglais, turc, arabe, kurde (interface multilingue + support RTL pour l'arabe et le kurde sorani) ».

## État actuel

- 19 clés manquent en turc, arabe et kurde (dont `payments.outstanding`, `meetings.decisionsDueReview`).
- Politique de confidentialité et texte du consentement (045) : à relire en priorité.
- Messages d'erreur (052) et texte de session expirée : à relire.
- Textes des notifications (032) : à relire.
- Remplacements (016) et badge des professeurs (058) : à relire.
- Réglage de la tolérance de retard (014) : à relire.
- Fermetures et prochaines séances (017) : à relire.
- Clôture de l'année (024) et sélecteur d'année (025) : à relire.
- Suivi de la semaine des enfants (042) et fiche enfant modifiable par le parent (043) : à relire.
- Demandes d'effacement et nouveau paragraphe de la politique de confidentialité (046) : à relire.
- Textes ajoutés avec 006, 007, 008, 012, 013, 014 et 015 (séance, présences, inscriptions, connexion) : à inclure dans la relecture.
- Les dates sont formatées en anglais dans toutes les langues.
- Rôles affichés bruts (« ADMIN ») hors du menu latéral (corrigé là avec 041), messages d'erreur de l'API en anglais.
- Le menu indique « Kurdî » alors que les textes sont en sorani.
- Changer la langue dans les paramètres ne change pas l'affichage : la comparaison se fait après la mise à jour.

## Spécification

- Ajouter les textes et un contrôle automatique des clés manquantes.
- Formater les dates avec la langue active.
- Renvoyer des codes d'erreur traduits par l'interface.
- Afficher « کوردی » et appliquer la langue enregistrée à la connexion.
- Faire relire turc, arabe et sorani par des personnes qui les parlent.

## Critères d'acceptation

- Aucun texte manquant ni nom de clé visible dans les 5 langues.
- Arabe et kurde restent lisibles de droite à gauche sur téléphone.

## Réalisation partielle (22/12/2026) : reste la relecture

Fait (partie code) :
- Les 17 textes manquants en turc, arabe et sorani sont ajoutés (dont `payments.outstanding`, `meetings.decisionsDueReview`). `tests/unit/messages.test.ts` vérifie que chaque langue a exactement les clés du français et aucun texte vide.
- Dates dans la langue active, au fuseau du centre : module `src/components/dashboard/use-dates.ts` (`useDates` : jour, jour long, jj/mm). Il remplace les `format(..., "PP")` de date-fns (présences, tableau de bord, paiements, réunions, fiche enfant, décisions). Partout, le sorani est passé au navigateur en `ckb` (`intlLocale`) : `ku` donnait des dates en kurmandji, en alphabet latin.
- Le menu et les réglages affichent « کوردی » au lieu de « Kurdî ».
- La langue enregistrée s'applique à la connexion. Changer la langue dans Réglages s'applique tout de suite (la comparaison se faisait avec la nouvelle valeur). Changer de langue depuis le menu une fois connecté l'enregistre aussi.
- Le tableau de bord n'affiche plus le message technique d'une erreur (« Request failed (500) ») mais « Le chargement a échoué. » ; le détail traduit vient déjà d'ApiFeedback. Aucun autre rôle n'est affiché brut.
- Tests : `tests/unit/messages.test.ts` (9 cas) et `e2e/settings.spec.ts` (langue enregistrée, page en sorani de droite à gauche). 243 tests API et unitaires, 30 de bout en bout.

Reste à faire (hors de portée du code) : faire relire le turc, l'arabe et le sorani par des personnes qui les parlent, avec la liste ci-dessous, puis vérifier à l'œil l'arabe et le sorani sur téléphone. Les textes ajoutés aujourd'hui sont des traductions faites sans relecture.

## Nouveaux textes à relire (22/12/2026)

- `erasure.hint`, `erasure.askHint`, `privacy.rights.items[1]`, `privacy.retention.items[1]` : paiements gardés 10 ans avec les noms et les notes (Q14).
- `courses.collective`, `courses.collectiveName`, `courses.collectiveHint`, `session.searchStudent`, `session.collectiveHint`, `session.shown` (pluriels turc et sorani à vérifier).
- `notifications.collectiveCourse` : mot inséré dans « Le cours {className} du… ». Vérifier l'accord dans chaque langue, surtout en arabe (« درس جماعي ») et en sorani.
- `errors.roomTaken`, `errors.teacherBusy` (019) ; `jobs.*` et `notifications.types.ERASURE_DUE_SOON` / `ERASURE_OVERDUE` (031).
- `notifications.types.ABSENCE_ALERT.message` (texte du brief, avec le prénom) et `attendance.absencesInARow` (035). En français, « absent » ne s'accorde pas au féminin : à décider (« absent(e) » ?).
- 023 : `rooms.editRoom` … `reactivate`, `classes.editClass` … `confirmRemoveHint`, `settings.renameDiscipline` … `deleteDisciplineHint`, `payments.editPayment` … `deletePaymentHint`, `courses.editCourse` … `confirmRemoveCourseHint`, `errors.nameTaken`, `errors.inUse`, `errors.usedBy.*` (pluriels arabes à vérifier).
- 055 : `reports.discipline`, `reports.allDisciplines`, `reports.collectiveCourses`.
- 054 : `dashboard.today`, `noCourseToday`, `allCancelledToday`, `todaySessions`, `todayPresent`, `todayAbsent`, `teachersLate`, `toTake`, `allTaken`, `yearAttendanceRate`, `decisionsDue`, `seePayments`, `seeAttendance`.
- 047 : `schoolYear.closeRetention`, `retentionDue`, `purgedOn`, `simulate`, `simulation`, `notifications.types.ARCHIVE_PURGE_SOON` et `ARCHIVE_PURGED`, `jobs.names.archive-retention`.
- 040 : `reports.sessionsHeld`, `reports.presences`, `reports.studentHoursTotal`, `reports.teacherHoursTotal`, `reports.hoursNote`, `reports.teacherHours` (modifié) ; `reports.studentsPerClass` et `reports.exportHint` ajoutés en tr, ar, ku.
- 038 : `meetings.delete`, `meetings.deleteConfirm`, `errors.usedBy.decisions`. Dates des réunions affichées en anglais (`format(..., "PPP")` sans langue) : à corriger.
- 033 : `settings.courseReminder*`, `dashboard.nextCourse`, `dashboard.noNextCourse`, `dashboard.homeworkToPrepare`, `notifications.types.COURSE_REMINDER`, `notifications.homeworkPrefix`, `jobs.names.course-reminders`.
- 027 : `courseGoal.*`, `notifications.types.COURSE_GOAL_REACHED`.
- 026 : `reEnrollment.*`, `notifications.types.REENROLLMENT_OPEN` et `REENROLLMENT_APPROVED`.
- `roles.*`, `admins.*` et `errors.lastAdmin` (041). Les rôles sont maintenant traduits dans le menu latéral ; ailleurs, à vérifier.
- 051 : `install.*` (étapes d'installation sur iPhone et Android : vérifier les noms des menus dans chaque langue).
- 029 : `email.*` (contenu des emails), `emailSettings.*`, `jobs.names.email-retries`.
- 053 : `passwordReset.*` (mot de passe oublié, changement, mot de passe de l'enfant, email du lien).
- 036 : `boardMembers.*` (membres du bureau, mandats, présence aux réunions).
- 020 : `appraisal.*` (appréciation générale), `schoolYear.simulation` complété.
- 059 : `courseGoal.classCoursesOnly`.
- 030 : `push.*` (notifications push, écran verrouillé, activation par appareil).
- Mode démo : `auth.demoTitle`, `auth.demoHint`, `auth.demoUse`, `auth.demoRoles.*` (encadré des comptes de démonstration sur la page de connexion).
- 022 et 034 : `payments.feeSettings` … `freeNoAmount` (rythmes, montants, statuts, liste de relance ; pluriels de `monthsLate` à vérifier), `notifications.types.UNPAID_FEES`, `jobs.names.unpaid-fees`. Le pluriel ICU n'est utilisé qu'en français et en anglais.
- `meetings.notReviewed`, `reviewedOn`, `reasonRequired`, `editReview`, `undoReview`, `meetingOf`, `notifications.types.DECISION_REVIEW_DUE`, `jobs` « decision-reviews » (037).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
