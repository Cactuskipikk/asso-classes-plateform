# Mustafa Edu — Application de gestion éducative

Application tout-en-un pour une association culturelle : gestion des élèves, cours, présences, paiements, progression pédagogique, réunions de bureau.

## Stack technique

- **Next.js 15** (App Router, full-stack)
- **Prisma** + **PostgreSQL**
- **TailwindCSS** + **shadcn/ui** (UI moderne)
- **NextAuth v5** (authentification JWT)
- **next-intl** (multilingue : FR, EN, TR, AR, KU avec support RTL)
- **Recharts** (graphiques)
- **ExcelJS** + **PptxGenJS** (exports)
- **Zod** (validation)

## Installation et lancement

Prérequis : **Node.js 20 ou plus récent** (testé avec Node 24) et **PostgreSQL 14 ou plus récent**, installé sur la machine.

```bash
# 1. Installer les dépendances et générer le client de la base
npm ci
npx prisma generate

# 2. Créer une base locale
createdb asso_dev

# 3. Créer le fichier de configuration
cp .env.example .env
#    puis, dans .env :
#    - DATABASE_URL="postgresql://VOTRE_UTILISATEUR@localhost:5432/asso_dev"
#    - AUTH_SECRET : coller le résultat de  openssl rand -base64 32

# 4. Créer les tables et insérer les données de démonstration
npm run db:setup

# 5. Lancer le serveur de développement
npm run dev
```

`npx prisma generate` est nécessaire avec npm 12 et plus, qui ne lance plus les scripts d'installation par défaut ; il est sans effet gênant avec les versions précédentes. À relancer après chaque modification de `prisma/schema.prisma`.

L'application est alors accessible sur **http://localhost:3000**. Connectez-vous avec un des comptes de démonstration ci-dessous.

Les données de démonstration ne peuvent être écrites que dans une base locale : `npm run db:seed` refuse toute autre adresse.

### Variables d'environnement

| Variable | Rôle |
|----------|------|
| `DATABASE_URL` | Base PostgreSQL de l'application |
| `AUTH_SECRET` | Secret des sessions (obligatoire) |
| `NEXTAUTH_URL` | Adresse du site (`http://localhost:3000` en local) |
| `NEXT_PUBLIC_CENTER_TIMEZONE` | Fuseau horaire du centre, par défaut `Europe/Paris` |
| `CRON_SECRET` | Active la route des tâches quotidiennes (facultatif en local) |
| `TEST_DATABASE_URL` | Base des tests uniquement (voir ci-dessous) |

Les tâches quotidiennes (rappels, nettoyage) se lancent à la main en local avec `npm run jobs:daily`.

## Tests

Les tests **effacent leur base** : elle doit être locale et son nom doit finir par `_test`, sinon ils refusent de démarrer.

```bash
createdb asso_test
export TEST_DATABASE_URL="postgresql://VOTRE_UTILISATEUR@localhost:5432/asso_test"
npx playwright install chromium   # une seule fois
npm run test:all                  # types, lint, tests, build, navigateur
```

- `npm run test` : tests de l'API et des règles de gestion (Vitest).
- `npm run test:e2e` : parcours complets dans un navigateur de téléphone (Playwright). Ils utilisent l'application construite par `npm run build`.

GitHub exécute l'ensemble à chaque pull request.

## Déploiement

Voir [DEPLOYMENT.md](DEPLOYMENT.md) : choix de l'hébergeur, informations de l'association, variables d'environnement, étapes de mise en ligne et liste de contrôle avant l'ouverture aux familles.

## Comptes de test

Ces comptes sont créés par `npm run db:seed`, qui refuse toute base de production, et toute base distante sauf une base de démonstration confirmée ([DEPLOYMENT.md](DEPLOYMENT.md), section 6.10). Ils sont définis dans `src/lib/demo.ts`. Avec `DEMO_MODE=true`, la page de connexion les affiche.

| Rôle | Email | Mot de passe |
|------|-------|-------------|
| Admin | admin@mustafa.edu | Admin123! |
| Professeur titulaire | teacher1@mustafa.edu | Teacher123! |
| Professeur remplaçant | teacher2@mustafa.edu | Teacher123! |
| Parent | parent@mustafa.edu | Parent123! |
| Élève | student1@mustafa.edu | Student123! |
| Élève | student2@mustafa.edu | Student123! |

## Structure du projet

```
implementation/
├── prisma/
│   ├── schema.prisma          # Schéma de la base de données
│   ├── seed.ts                # Données de test
│   └── migrations/            # Évolutions du schéma
├── messages/                  # Traductions i18n
│   ├── fr.json, en.json, tr.json, ar.json, ku.json
├── src/
│   ├── app/
│   │   ├── [locale]/
│   │   │   ├── login/         # Page de connexion
│   │   │   ├── register/      # Inscription parent + enfants
│   │   │   └── dashboard/     # Tableau de bord
│   │   │       ├── page.tsx           # Dashboard principal
│   │   │       ├── students/          # Gestion élèves
│   │   │       ├── teachers/          # Gestion professeurs
│   │   │       ├── classes/           # Gestion classes
│   │   │       ├── courses/           # Planning des cours
│   │   │       ├── attendance/        # Pointage présences
│   │   │       ├── payments/          # Gestion paiements
│   │   │       ├── progress/          # Suivi progression
│   │   │       ├── rooms/             # Gestion salles
│   │   │       ├── meetings/          # Réunions de bureau
│   │   │       ├── reports/           # Exports Excel/PPT
│   │   │       ├── settings/          # Paramètres
│   │   │       └── children/          # Vue parent
│   │   └── api/                       # Routes API REST
│   ├── components/
│   │   ├── ui/                # 20 composants shadcn/ui
│   │   ├── layout/            # Sidebar, Header
│   │   └── dashboard/         # Composants partagés
│   ├── lib/                   # Règles métier : accès, planning, notifications, rapports…
│   └── i18n/                  # Configuration next-intl
├── tests/                     # Tests de l'API et des règles (Vitest)
├── e2e/                       # Parcours dans le navigateur (Playwright)
└── scripts/                   # Création d'admin, séances, tâches quotidiennes
```

## Fonctionnalités et travail en cours

Le cahier des charges est dans [bmad/project-brief.md](../bmad/project-brief.md). L'état de chaque fonction est suivi dans le dossier [issues](../issues/README.md) : `done/` pour ce qui est livré, `backlog/` pour ce qui reste à faire, `blocked/` pour ce qui attend une réponse ([QUESTIONS.md](../issues/QUESTIONS.md)).

## Commandes utiles

```bash
npm run dev          # Serveur de développement
npm run build        # Build production
npm run db:studio    # Interface visuelle Prisma Studio
npm run db:migrate   # Créer une migration après une modification du schéma
npm run db:deploy    # Appliquer les migrations
npm run db:seed      # Réinitialiser les données de démonstration (base locale)
npm run db:plan-sessions # Créer les séances manquantes jusqu'à la fin de l'année
npm run db:create-admin  # Créer le premier administrateur (voir DEPLOYMENT.md)
npm run jobs:daily   # Lancer les tâches quotidiennes
```
