# 037 - Permettre la revue des décisions à 3 mois

**Priorité :** P2 - Normale  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§4.10 : « Chaque décision est revue à 3 mois : appliquée ou non ? Si non, pourquoi ? »

## État actuel

Les décisions arrivées à échéance sont affichées et l'API permet de les revoir, mais aucun écran ne l'utilise.

## Spécification

- Sur chaque décision : « appliquée », ou « non appliquée » avec motif obligatoire, côté écran et API.
- Enregistrer la date de revue automatiquement.
- Afficher l'état de chaque décision et permettre de corriger une revue.

## Critères d'acceptation

- Une décision revue disparaît des échéances mais reste dans l'historique.
- « Non appliquée » sans motif est refusée.

## Remarques

Le rappel automatique à l'échéance peut être ajouté comme tâche de 031.

## Réalisation (22/12/2026)

- API `PUT /api/decisions/[id]` : `{ applied: true }`, `{ applied: false, notAppliedReason }` (motif obligatoire, refusé s'il est vide) ou `{ applied: null }` pour annuler la revue. La date de revue est enregistrée par le serveur ; le motif est effacé si la décision passe à « appliquée ».
- Nouvelle liste `GET /api/decisions/due` : décisions non revues dont l'échéance est atteinte (fin de journée au centre), **toutes années confondues**. Une décision prise en juin arrive à échéance en septembre, dans l'année suivante.
- Une revue reste possible après la clôture de l'année : c'est un fait postérieur, pas une modification de l'année passée (exception volontaire à la lecture seule de 024).
- Écran Réunions : composant `DecisionItem` (`src/components/dashboard/decision-item.tsx`) dans la carte « Décisions à réviser » et dans le détail de chaque réunion. Il affiche l'état (« Pas encore revue », « Appliquée », « Non appliquée » avec le motif), la date de revue, et les boutons pour revoir, corriger ou annuler une revue.
- Rappel automatique : tâche quotidienne `decision-reviews` (031) avec la notification `DECISION_REVIEW_DUE`, envoyée une fois à chaque admin à l'échéance.
- Textes ajoutés dans les 5 langues (à relire, voir 044).
- Tests : `tests/api/decisions.test.ts` (droits, motif obligatoire, sortie des échéances avec l'historique conservé, correction et annulation, année clôturée, rappel), `tests/api/jobs.test.ts`, `e2e/decisions.spec.ts` (revue sur téléphone) et `e2e/settings.spec.ts`. 188 tests API, 22 tests de bout en bout.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
