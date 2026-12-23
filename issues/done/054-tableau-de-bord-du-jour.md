# 054 - Recentrer le tableau de bord admin sur la journée

**Priorité :** P3 - Basse  
**Taille :** S

## Dépendances

**Dépend de :**
- **008** : Créer l'écran admin de validation des inscriptions
- **014** : Fiabiliser le calcul automatique des retards

**Débloque :**
- Aucune

## Consigne d'origine

§5.3 : « L'admin consulte le tableau de bord : fréquentation du jour, alertes impayés, absences répétées. »

## État actuel

Le taux affiché porte sur toutes les présences depuis toujours, et non sur la journée. Les inscriptions en attente n'apparaissent pas.

## Spécification

- Présents, absents et retards du jour, et cours non encore pointés.
- Inscriptions à valider, impayés, absences répétées et décisions à revoir, avec un lien vers l'action.
- Garder la tendance de l'année, clairement distinguée.

## Critères d'acceptation

- Les chiffres du jour changent dès qu'un professeur enregistre son pointage.
- Un jour sans cours affiche un message adapté, pas 0 %.

## Réalisation (22/12/2026)

- Carte « Aujourd'hui » en tête du tableau de bord admin (`src/components/dashboard/today-card.tsx`, calcul dans `src/lib/today.ts`) : nombre de cours, présents, absents, professeurs en retard (badge après l'heure), et la liste des cours commencés sans appel, chacun avec un lien vers sa séance. Le calcul est fait à chaque chargement : il change dès qu'un professeur enregistre l'appel.
- Jour sans cours : « Pas de cours aujourd'hui. » (ou « Les N cours du jour sont annulés. »), jamais 0 %.
- Liens vers l'action : inscriptions à valider et effacements (existants), nouveau « N décisions du bureau à revoir » vers Réunions, « Voir les paiements » sous les impayés, « Voir les présences » sous les absences répétées.
- Tendance de l'année gardée, renommée « Présence sur l'année » : elle ne porte plus sur toutes les présences depuis toujours mais sur les séances tenues de l'année active (même règle que les rapports, 039/040).
- Les élèves ne sont plus notés en retard depuis 015 : les « retards du jour » sont ceux des professeurs.
- Tests : `tests/api/today.test.ts` (jour sans cours et cours annulé ; appels, retards et cours sans appel selon l'heure ; chiffres mis à jour après l'appel d'un professeur), `e2e/today.spec.ts`. 252 tests API et unitaires, 31 de bout en bout.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
