# Suivi des issues

Une issue = un fichier numéroté. **Le dossier où il se trouve donne son statut.**

| Dossier | Signification |
|---|---|
| `backlog` | À faire. Vérifier que les issues de « Dépend de » sont terminées avant de commencer |
| `on-going` | En cours |
| `blocked` | Attend une décision ou une information extérieure, voir [QUESTIONS.md](QUESTIONS.md) |
| `done` | Terminée et vérifiée |

Pour changer un statut, déplacer le fichier sans changer son nom, par exemple :
`git mv issues/backlog/001-*.md issues/on-going/`

Une nouvelle issue prend le numéro suivant. Un numéro n'est jamais réutilisé.

## Esprit général du projet

- Remplacer le papier et Excel d'une association culturelle : environ 130 élèves, 10 professeurs et 9 membres du bureau.
- Les utilisateurs ne sont pas techniques. Professeurs, parents et élèves utilisent surtout leur téléphone ; l'admin travaille surtout sur ordinateur.
- Priorité à la simplicité : peu d'étapes, des mots courants, des erreurs compréhensibles.
- Les données concernent des mineurs : chacun ne voit que ce qui le concerne, et ce contrôle se fait côté serveur.
- Cinq langues (français, anglais, turc, arabe, kurde sorani), avec lecture de droite à gauche pour les deux dernières.
- Hors périmètre de la V1 : messagerie interne, paiement en ligne, comptabilité avancée, visioconférence, certificats, SMS et WhatsApp, mode hors-ligne.

Référence : [project-brief.md](../bmad/project-brief.md). En cas d'écart entre une issue et le brief, le brief l'emporte, sauf décision écrite dans QUESTIONS.md.

## Principes techniques

- Application dans `implementation/` : Next.js 15, Prisma, PostgreSQL, NextAuth, next-intl, Zod. Les chemins `src/...` cités dans les issues partent de ce dossier.
- Réutiliser l'existant (`src/lib/`, `src/components/ui/`) et éviter les règles métier recopiées.
- Tout changement de schéma passe par une migration (issue 003) et préserve les données.
- Ne jamais lancer de test ou de seed sur une base réelle.

## Définition de « terminé »

- Les critères d'acceptation sont vérifiés, y compris les droits de chaque rôle.
- Types et compilation passent, ainsi que les tests une fois l'issue 010 livrée. Les règles métier ajoutées sont testées.
- Les textes visibles existent dans les 5 langues.
- Les écrans pour professeurs, parents et élèves sont vérifiés à la taille d'un téléphone.

## Lire une issue

- **Priorité :** voir le tableau ci-dessous. La fiche fait foi ; reporter tout changement dans la liste en bas de page.
- **Taille :** S, M ou L, en ordre de grandeur relatif.
- **« Confirmé »** dans « État actuel » : constaté le 21/12/2026 par un essai sur une copie isolée. Le reste vient de la lecture du code et peut avoir changé depuis.
- **« Proposition »** ou **« hypothèse »** : choix qui n'est pas dans le brief.

## Priorités

| Niveau | Quand la traiter |
|---|---|
| **P0 - Critique** | Avant toute mise en ligne : sécurité, obligation légale, risque de perte de données ou parcours central cassé |
| **P1 - Haute** | Juste après : indispensable à un usage quotidien fiable |
| **P2 - Normale** | Prévue dans la V1, mais un contournement temporaire est possible |
| **P3 - Basse** | Confort, finition ou besoin plus lointain |

**Choisir la prochaine issue :** dans `backlog`, prendre la priorité la plus haute dont toutes les dépendances sont dans `done`. À égalité, prendre celle qui en débloque le plus.

Une issue n'est jamais plus prioritaire que celles dont elle dépend. Pour lister les P0 à faire :
`grep -l "Priorité :\*\* P0" issues/backlog/*.md`

L'issue 049 est critique mais bloquée par le choix de l'hébergeur (Q1). L'issue 045 attend les informations de l'association (Q10).

## Liste des issues

Les statuts ne sont pas repris ici, pour éviter les écarts : c'est le dossier qui fait foi.

### P0 - Critique

| N° | Titre | Taille | Dépend de |
|---|---|---|---|
| 001 | Ne plus exposer les mots de passe hachés dans l'API | S | - |
| 002 | Limiter chaque rôle aux données qui le concernent | M | - |
| 003 | Séparer déploiement, migrations et données de test | M | - |
| 004 | Limiter la modification de la progression aux élèves du professeur | S | 002 |
| 005 | Faire expirer et révoquer les sessions | M | - |
| 006 | Limiter les tentatives de connexion et d'inscription | M | 003 |
| 007 | Mettre les inscriptions en attente et les enregistrer en une fois | L | 003 |
| 010 | Mettre en place les tests et la vérification automatique | M | - |
| 012 | Réparer « Mes cours » pour les professeurs et les élèves | M | 002 |
| 013 | Permettre au professeur de remplir et clôturer une séance | L | 012 |
| 014 | Fiabiliser le calcul automatique des retards | M | - |
| 015 | Recharger un pointage déjà enregistré | S | - |
| 058 | Faire badger les professeurs à leur arrivée | M | 013, 014, 016 |
| 045 | Publier la politique de confidentialité et le registre | M | - |
| 049 | Mettre en place les sauvegardes et tester la restauration | M | - |
| 057 | Contrôler la base en ligne et désactiver les comptes de test | S | 003 |

### P1 - Haute

| N° | Titre | Taille | Dépend de |
|---|---|---|---|
| 008 | Créer l'écran admin de validation des inscriptions | M | 007 |
| 009 | Traiter les vulnérabilités des dépendances | M | 010 |
| 016 | Gérer les remplacements de bout en bout | L | 002, 012 |
| 017 | Générer les séances de l'année scolaire | L | 003, 014 |
| 021 | Accepter le tarif gratuit à 0 € | S | - |
| 022 | Rattacher un tarif à chaque élève et fiabiliser les impayés | L | 003, 021 |
| 024 | Clôturer une année scolaire et remettre les compteurs à zéro | L | 003 |
| 025 | Réserver l'historique des années passées à l'admin | M | 002, 024 |
| 028 | Centraliser la création et l'envoi des notifications | M | 003 |
| 029 | Envoyer les notifications par email | M | 028 |
| 042 | Compléter le suivi par enfant dans l'espace parent | M | 013 |
| 043 | Permettre au parent de gérer les informations de ses enfants | M | 002, 007 |
| 046 | Traiter les demandes d'effacement | L | 003, 028 |
| 048 | Chiffrer les données personnelles au repos | M | 003 |
| 050 | Compléter la protection CSRF et les en-têtes de sécurité | S | - |
| 051 | Fournir l'accès mobile iOS et Android | L | 012, 013 |
| 052 | Afficher les erreurs et les confirmations à l'utilisateur | M | - |

### P2 - Normale

| N° | Titre | Taille | Dépend de |
|---|---|---|---|
| 018 | Rendre les cours collectifs réellement collectifs | M | 003, 012 |
| 019 | Compléter le contrôle des conflits de planning | M | - |
| 020 | Définir et afficher le niveau de l'élève | M | 003, 013 |
| 031 | Exécuter des tâches planifiées | M | 014, 028 |
| 032 | Notifier les événements importants | M | 007, 008, 016, 028 |
| 034 | Alerter l'admin des impayés de 2 mois | S | 022, 031 |
| 035 | Corriger l'alerte après 3 absences consécutives | S | 028 |
| 036 | Gérer les vrais membres du bureau | M | 003 |
| 037 | Permettre la revue des décisions à 3 mois | S | - |
| 039 | Compléter le rapport PowerPoint | M | 013, 016 |
| 041 | Permettre plusieurs administrateurs | M | 003, 005 |
| 053 | Permettre de réinitialiser un mot de passe oublié | M | 006, 029 |

### P3 - Basse

| N° | Titre | Taille | Dépend de |
|---|---|---|---|
| 011 | Corriger la documentation d'installation | S | 003 |
| 023 | Compléter les écrans de gestion admin | M | - |
| 026 | Gérer la réinscription annuelle | L | 008, 024 |
| 027 | Finaliser le compteur et la récompense des 70 cours | S | 024 |
| 030 | Envoyer les notifications push | L | 028, 051 |
| 033 | Envoyer les rappels de cours à J-1 ou J-2 | M | 017, 031 |
| 038 | Corriger la suppression d'une réunion | S | - |
| 040 | Fiabiliser l'export Excel et la page Rapports | M | 016, 024 |
| 044 | Compléter les traductions et l'affichage par langue | M | - |
| 047 | Supprimer les archives après 3 ans | M | 024, 031, 046 |
| 054 | Recentrer le tableau de bord admin sur la journée | S | 008, 014 |
| 055 | Filtrer statistiques et rapports par discipline | S | 040 |
| 056 | Rendre la recherche d'élèves tolérante | S | - |
| 059 | Ne compter que les cours de la classe pour les 70 cours | S | 027 |
