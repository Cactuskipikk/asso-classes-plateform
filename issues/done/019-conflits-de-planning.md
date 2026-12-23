# 019 - Compléter le contrôle des conflits de planning

**Priorité :** P2 - Normale  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§4.5 : « une salle ne peut pas accueillir deux cours simultanément ».

## État actuel

- Le conflit de salle est bien refusé, mais il tient aussi compte des cours d'autres années scolaires.
- Un même professeur peut être placé sur deux cours simultanés (confirmé).
- La modification d'un cours ne vérifie pas que classe, professeur et salle existent.
- Deux créations simultanées peuvent passer toutes les deux.

## Spécification

- Contrôler salle et professeur dans la même année scolaire, à la création comme à la modification.
- Exécuter contrôle et écriture dans une même transaction protégée.
- Message précis : quel cours occupe déjà le créneau.

## Critères d'acceptation

- Double réservation de salle ou de professeur refusée, deux cours qui se suivent acceptés.
- Un cours d'une année passée ne bloque pas la nouvelle.

## Remarques

Le conflit de professeur n'est pas écrit dans le brief : c'est une déduction de bon sens.

## Réalisation (22/12/2026)

- **Contrôle** ([planning.ts](../../implementation/src/lib/planning.ts)) : à la création comme à la modification d'un cours, on refuse une salle déjà prise et un professeur déjà occupé. La comparaison se limite aux cours actifs de la même année scolaire et au même jour ; deux cours qui se suivent (10:30 puis 10:30) sont acceptés. Le cours modifié n'est pas comparé à lui-même.
- **Références** : la modification vérifie maintenant aussi que la classe (même année), le professeur et la salle existent et sont actifs, comme la création.
- **Simultanéité** : contrôle et écriture se font dans une même transaction, après un verrou PostgreSQL (`pg_advisory_xact_lock`). Deux réservations simultanées s'attendent : une seule passe, l'autre reçoit le conflit.
- **Message précis** : réponse 409 `room_taken` ou `teacher_busy`, avec le cours, le professeur, la salle et l'horaire en place. L'interface affiche par exemple « Salle déjà prise : Grande salle accueille « Cours collectif » de 00:00 à 23:59. », dans les 5 langues.
- Le conflit de salle répondait 400 ; il répond maintenant 409, comme le conflit de professeur.
- **Tests** : [planning.test.ts](../../implementation/tests/api/planning.test.ts) (5 cas, dont deux créations simultanées) ; e2e : message affiché depuis le formulaire, dans [collective.spec.ts](../../implementation/e2e/collective.spec.ts).
- **Tests e2e rendus indépendants de la date** : ils créaient des cours « toute la journée » pour les professeurs de démonstration, qui pouvaient alors être en conflit avec leurs vrais cours selon le jour de lancement. Chaque test concerné a maintenant son propre professeur (`createTeacher` dans [support.ts](../../implementation/e2e/support.ts)).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
