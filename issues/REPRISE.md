# Point de reprise (22/12/2026)

À lire au début d'une nouvelle session, avec [README.md](README.md) (principes des issues) et [QUESTIONS.md](QUESTIONS.md).

## Où en est le projet

- Application : `implementation/` (Next.js 15, Prisma 6 / PostgreSQL, NextAuth v5, next-intl en 5 langues : fr, en, tr, ar, ku sorani).
- Issues : 54 terminées (`done/`), 2 en cours, 1 en attente (`backlog/` : 044, relecture humaine), 2 bloquées par une question (048, 049 : hébergeur).
- **Rien n'est commité** : tout le travail est dans l'arbre de travail de `main`. Ne commiter que sur demande, sur une branche.
- Dernières vérifications (29/12, après le mode démo et le protocole Vercel + Neon) : types 0 erreur ; lint 0 erreur (10 avertissements anciens) ; 313 tests API et unitaires ; 38 tests de bout en bout (téléphone) ; schéma conforme aux migrations.
- 30/12 : **CI verte** pour la première fois (commit `69c9803`). Les e2e plus lents en CI révélaient deux pièges : le texte d'un toast existe en double pendant 1 s (copie pour lecteurs d'écran), d'où `toastMessage()` dans `e2e/support.ts` ; et une relance (`retries: 1` en CI) retombe sur les données du premier essai, d'où `uniqueLetters()`. Beaucoup d'autres tests ne supportent pas encore d'être rejoués (`--repeat-each 2` : 19 échecs au second passage) : à corriger si une relance en CI échoue de nouveau pour cette raison.
- 30/12 : passage à **Node 24** partout (CI, `engines` dans `package.json`, Vercel, docs) : la CI échouait à `npm ci` car le lock, écrit par un npm récent, était refusé par npm 10 (Node 22). Retrait de `ignoreCommand` de `vercel.json` : il annulait aussi les déploiements de production (« Canceled by Ignored Build Step »). Deux projets Vercel suivent le dépôt : `asso-classes-plateform` et `asso-classes-plateform-snwy`.
- 29/12 : protocole de mise en ligne gratuite Vercel + Neon (DEPLOYMENT.md section 6, `vercel.json`, `.github/workflows/backup.yml` désactivé tant que `BACKUP_ENABLED` n'est pas `true`). Mode démo `DEMO_MODE=true` (6.10) : comptes du seed affichés sur la page de connexion, définis dans `src/lib/demo.ts` ; emails bloqués ; seed accepté sur une base distante seulement avec `DEMO_MODE=true` et `SEED_DEMO_HOST` égal à son hôte. Les e2e tournent en mode démo. `htmlLimitedBots` dans `next.config.ts` : sans lui, la page de connexion, devenue dynamique, laissait un second lien manifest dans la page. `npm run db:reset-demo` (efface, migre, remplit une base de démo ; Prisma refuse de l'exécuter pour une IA sans accord explicite : c'est l'utilisateur qui le lance). Le projet Vercel + Neon de juin a une base créée par `db push` + seed : à remettre à zéro en site de démo (DEPLOYMENT.md 6.10). `e2e/collective.spec.ts` a échoué une fois sur cinq exécutions complètes (jamais seul) : instabilité à surveiller, cause non trouvée.

## Ce qui a été fait (session du 21-22/12/2026)

- Sécurité et fondations : 001-008, 050 (CSRF, en-têtes), 052 (erreurs affichées), 057, 009 (dépendances : 21 alertes → 2 justifiées).
- Professeurs : 012 (« Mes cours »), 013 (contenu, devoirs, clôture), 014-015 (retards, pointage rechargé), 016 (remplaçants), 058 (badge du professeur ; les élèves sont seulement présents ou absents, bouton « Tous présents »).
- Notifications : 028 (service unique `notify()` avec clé anti-doublon), 032 (événements).
- Planning : 017 (séances de l'année, fermetures), 018 (cours collectifs), 019 (conflits de salle et de professeur, verrou PostgreSQL).
- Années scolaires : 024 (clôture, lecture seule), 025 (historique réservé à l'admin).
- Absences : 035 (une alerte au parent par série, texte du brief, retirée si la série est corrigée ; calcul dans `src/lib/absences.ts`).
- Bureau : 037 (revue des décisions à 3 mois, toutes années, possible après clôture ; rappel quotidien `decision-reviews`).
- Rapports : 039 (PowerPoint complet ; calcul partagé `src/lib/reports.ts`, à reprendre dans 040).
- Multi-admin : 041 (cumul des rôles, espace actif choisi dans le menu ; `src/lib/admin-rights.ts`, rôle effectif recalculé à chaque requête).
- Documentation : 011 (README d'installation vérifié sur une copie neuve ; `npx prisma generate` nécessaire avec npm 12).
- Gestion : 023 (modifier, désactiver ou supprimer salles, classes, disciplines, paiements, cours ; refus si encore utilisé ; `src/lib/usage.ts`).
- Archives : 047 (Q16) anonymise 3 ans après la clôture (`src/lib/retention.ts`, tâche `archive-retention`, simulation dans Réglages).
- Langues : clés vérifiées par `tests/unit/messages.test.ts` (tout nouveau texte doit exister dans les 5 langues) ; dates avec `useDates` / `intlLocale` (`src/components/dashboard/use-dates.ts`), jamais `format` de date-fns à l'écran.
- Rapports et exports : 039 et 040 partagent `buildYearReport` (totaux identiques écran / Excel / PowerPoint) ; Excel dans `src/lib/excel-export.ts`.
- Rappels de cours : 033 (tâche `course-reminders`, réglage `courseReminderDays`, « Prochain cours » de l'élève). Types de notification : liste unique dans `src/lib/notification-types.ts`, à compléter pour tout nouveau type.
- Cotisations : 022 (Q4 : rythme mensuel, trimestriel ou annuel au choix ; tarif réduit décidé par l'admin) et 034 (alerte quotidienne). Calcul unique `src/lib/fees.ts`, montants en décimal (extension Prisma, type `Tx`).
- Compteur des 70 cours : 027 (calcul serveur dans `src/lib/course-goal.ts`, récompense `CourseReward` cochée par l'admin).
- Réinscription : 026 (campagne de l'année active ; parent répond par enfant ; l'admin place les confirmés ; `src/lib/re-enrollment.ts`).
- Familles : 021 (paiements gratuits), 042 (suivi par enfant), 043 (le parent gère la fiche de l'enfant), 046 (effacement RGPD).
- 031 : tâches quotidiennes (`/api/cron/daily` avec `CRON_SECRET`, ou `npm run jobs:daily`), journal `JobRun`, carte dans Paramètres.
- Fin de journée du 22/12 : 029 emails (Brevo, `src/lib/email/`, tâche `email-retries`, carte Emails), 051 site installable (manifeste, icônes, service worker, carte et bandeau d'installation), 053 mot de passe oublié (lien unique d'1 heure, changement dans Paramètres, mot de passe de l'enfant par le parent), 036 membres du bureau (`BoardMember`, mandats, présence par membre), 020 appréciation générale (`StudentAppraisal`, saisie dans la séance, « Niveau actuel » pour la famille), 059 (les cours collectifs ne comptent plus pour les 70), 030 notifications push (Web Push, `src/lib/push/`, activation par appareil dans Paramètres).
- Fiche administrateur (22/12) : document Claude https://claude.ai/artifact/G7DbqxpQH2idmd7apZFm3V (réglages, gestes réguliers, alertes, délais, calendrier ; complétée le 22/12 avec le bureau, les essais d'envoi, le mot de passe oublié et les 70 cours). À mettre à jour quand un écran ou un réglage change.
- Documentation : [DEPLOYMENT.md](../implementation/DEPLOYMENT.md) (hébergeur, variables, étapes, tâches, liste de contrôle) ; coordonnées de l'association dans [config/association.json](../implementation/config/association.json).

## Ce qu'il reste à faire

**En cours**
- 010 (tests) : en place ; à garder à jour.
- 045 (politique de confidentialité) : remplir `config/association.json` et faire relire le texte.

**Backlog** : seule 044 reste (partie code faite ; reste la relecture par des locuteurs, liste des textes dans l'issue, complétée jusqu'à 030).

**Base réelle** : 10 migrations du 22/12 à appliquer avec `npm run db:deploy` (après sauvegarde) : `20261222130000_re_enrollments`, `140000_course_rewards`, `150000_course_reminders`, `160000_archive_retention`, `170000_fees` (montants passés en décimal, tarifs repris des règlements), `180000_emails`, `190000_password_resets`, `200000_board_members` (les personnes déjà pointées deviennent des membres liés à leur compte ; présences gardées), `210000_student_appraisals`, `220000_push_devices`. Puis régler la cotisation de l'année dans Paiements et saisir les membres du bureau (fonction, début de mandat).

**Dépendance ajoutée** : `web-push` (030) dans `package.json` : lancer `npm install` (ou `npm ci`) dans `implementation/` avant le prochain build.

**À fournir ou faire hors du code** :
- Brevo : domaine et adresse d'expédition (DEPLOYMENT.md, 4 ter).
- Push : générer les clés VAPID (`npx web-push generate-vapid-keys`, DEPLOYMENT.md, 4 quater), puis tester sur un iPhone et un Android réels, application installée et fermée.
- Installation (051) et mot de passe oublié (053) : à essayer sur de vrais téléphones une fois le site en ligne en HTTPS.
- 059 : sur la vraie base, un élève qui n'atteignait 70 que grâce aux cours collectifs voit son compteur baisser.
- Audit npm (22/12) : alertes existantes, aucune venant de `web-push` : `zod` (élevée, mémoire sur de très grandes listes), `image-size` et `browserslist` (via les outils de build), `vitest` (outil de test seulement). À traiter avec 009.

**Bloquées par une question** (voir QUESTIONS.md) :
- 048 chiffrement, 049 sauvegardes → choix de l'hébergeur (Q1), pas encore fait.
- Reportées : Q9 enfants sans email (V1.1 ; email obligatoire d'ici là), Q12 import (saisie à la main ; historique repris plus tard par un agent).

## Décisions prises avec l'utilisateur

- Les professeurs ont accès aux coordonnées des parents de leurs élèves.
- Seuls les professeurs badgent (retard du professeur, tolérance 10 min paramétrable). Les élèves sont seulement présents ou absents.
- Le badge reste possible jusqu'à la fin du cours.
- L'admin saisit les fermetures (vacances, fériés).
- Un professeur ou un parent nommé admin garde son rôle et passe d'un espace à l'autre (Q15).
- Effacement d'un enfant : les paiements gardent le nom de l'enfant et du payeur, et leurs notes (pièces comptables, 10 ans).
- Hébergeur non choisi ; l'application n'est pas encore déployée.
- Coordonnées de l'association : dans `implementation/config/association.json`, à remplir par l'association.

## À avoir en tête

- **Répondre en français.**
- **Ne jamais lancer les tests ni le seed sur une vraie base**, ni utiliser le `.env` du projet. Les tests exigent une base PostgreSQL locale dont le nom finit par `_test` (`TEST_DATABASE_URL`).
- `.git/config` contient un jeton GitHub en clair : ne jamais l'utiliser ni le recopier ; l'utilisateur doit le révoquer.
- `implementation/` n'a pas de `node_modules` : les sessions travaillent sur une copie synchronisée (rsync) hors du projet, avec le PostgreSQL 14 Homebrew local et la base `asso_classes_test` (créée le 22/12). Dans la copie, `npm ci` ne lance pas les scripts d'installation : faire `npx prisma generate` ensuite. Il faudra recréer un tel environnement (ou lancer `npm ci` après accord).
- Commandes utiles (depuis la copie de travail) : `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, build puis `npx playwright test` (projet « phone »).
- Règles d'accès centralisées dans `src/lib/access.ts` (dont `courseStudentsWhere` pour le registre d'un cours) ; heure du centre dans `src/lib/center-time.ts` ; notifications via `notify()` ; tâches quotidiennes dans `src/lib/jobs.ts` ; contrôle du planning dans `src/lib/planning.ts`.
- Une année clôturée est en lecture seule (409 `year_closed`) ; seuls les admins voient les années passées.
- Push : sans clés VAPID, les messages vont dans `testPushOutbox` (comme `testOutbox` pour les emails). Les e2e ont leurs propres clés de test dans `playwright.config.ts` et simulent l'abonnement du navigateur.
- Les tests e2e qui créent un cours « toute la journée » utilisent un professeur créé pour l'occasion (`createTeacher` dans `e2e/support.ts`), sinon ils entrent en conflit avec les cours de démonstration selon le jour.
- Chaque issue terminée reçoit une section « Réalisation » et passe dans `done/` ; les nouveaux textes à relire sont notés dans 044.
