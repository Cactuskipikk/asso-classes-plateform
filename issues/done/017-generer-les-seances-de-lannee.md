# 017 - Générer les séances de l'année scolaire

**Priorité :** P1 - Haute  
**Taille :** L  
**Questions liées :** Q7 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **014** : Fiabiliser le calcul automatique des retards

**Débloque :**
- **033** : Envoyer les rappels de cours à J-1 ou J-2

## Consigne d'origine

§4.3 : « Planning hebdomadaire récurrent sur l'année scolaire (septembre → fin juin) » et « Possibilité d'annuler un cours ponctuellement ».

## État actuel

Une séance n'existe que lorsqu'un professeur ouvre le pointage du jour. L'admin ne peut donc ni annuler un cours à venir, ni prévoir un remplacement.

## Spécification

- Créer les séances de l'année à la création d'un cours récurrent, sans doublon si l'opération est relancée.
- Si l'horaire change, mettre à jour seulement les séances futures non commencées.
- Prévoir des périodes de fermeture gérées par l'admin (vacances, jours fériés), qui n'ont pas de séance.
- Ajouter une contrainte d'unicité cours + date.

## Critères d'acceptation

- Un cours du samedi crée une séance chaque samedi de l'année, hors fermetures.
- L'admin peut annuler une séance future ; les séances passées ne changent jamais.

## Remarques

Q7 précise les périodes de fermeture. Hypothèse par défaut : l'admin les saisit.

## Réalisation

- **Planification** ([session-plan.ts](../../implementation/src/lib/session-plan.ts)) : une séance par semaine, à midi heure du centre, d'aujourd'hui (ou du début de l'année) jusqu'à la fin de l'année scolaire, hors fermetures. La contrainte d'unicité cours + date empêche les doublons, donc relancer ne crée rien de plus.
- **Déclenchement** : à la création d'un cours ; à sa modification (si le jour change, les séances futures non commencées sont retirées puis recréées au bon jour) ; à sa désactivation, les séances futures non commencées sont retirées.
- **Séance « non commencée »** : après aujourd'hui, prévue, sans contenu, devoirs, remplaçant, badge ni présence. Les autres, et toutes les séances passées, ne bougent jamais.
- **Fermetures** (hypothèse Q7 : l'admin les saisit) : carte « Fermetures » dans les paramètres, API `/api/closures`. Ajouter une fermeture retire les séances non commencées de la période ; celles déjà préparées sont gardées et signalées à l'admin, qui les annule depuis « Cours ». Supprimer une fermeture recrée ses séances.
- **Écran des cours** : « Prochaines séances » (les 6 suivantes) puis « Séances passées ». L'admin peut annuler une séance à venir.
- Le tableau de bord n'affiche plus de séances futures dans l'activité récente. Les dates des séances du jeu de test sont à midi.
- **Base existante** : `npm run db:plan-sessions` crée les séances des cours actifs (étape ajoutée à `implementation/DEPLOYMENT.md`).
- Tests : [session-plan.test.ts](../../implementation/tests/api/session-plan.test.ts) (9 cas).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
