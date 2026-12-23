# 022 - Rattacher un tarif à chaque élève et fiabiliser les impayés

**Priorité :** P1 - Haute  
**Taille :** L  
**Questions liées :** Q4 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **021** : Accepter le tarif gratuit à 0 €

**Débloque :**
- **034** : Alerter l'admin des impayés de 2 mois

## Consigne d'origine

§4.8 : « Saisie de chaque règlement avec sa date » et « Alerte automatique envoyée à l'admin après 2 mois d'impayé (liste de relance) ».

## État actuel

- Le tarif est porté par le paiement, pas par l'élève : un élève gratuit est signalé impayé (confirmé).
- Un élève inscrit hier est aussi signalé impayé, et juillet-août comptent comme des mois dus.
- La page Paiements compte dès 1 mois manquant, le tableau de bord à partir de 2. Le calcul est écrit à plusieurs endroits.

## Spécification

À préciser après Q4. Proposition :
- Un tarif et une date de début par élève et par année scolaire.
- Un règlement couvre une période précise, distincte de sa date d'encaissement.
- Un seul calcul des impayés, côté serveur, utilisé partout. Les élèves gratuits et les mois hors année scolaire sont exclus.
- La liste de relance affiche le contact du parent et le montant dû.
- Stocker les montants en décimal, pas en `Float`.

## Critères d'acceptation

- Gratuit : jamais relancé. Nouvel inscrit : relancé seulement après 2 mois réellement dus.
- Le tableau de bord et la page Paiements donnent la même liste.

## Réalisation (22/12/2026)

Réponse à Q4 : les trois rythmes, au choix de l'admin ; le tarif réduit est décidé par l'admin, élève par élève (droit et montant) ; pas de réduction automatique pour plusieurs enfants.

- **Réglage de l'année** (carte « Cotisation de l'année », page Paiements ; `PUT /api/school-years/[id]/fees`) : rythme mensuel, trimestriel ou annuel, montant normal par période, mois dus (septembre à juin par défaut). Les trimestres découpent les mois dus en 3 (sept.-déc., janv.-mars, avr.-juin). Lecture seule une fois l'année close.
- **Tarif de l'élève** (modèle `StudentFee`, une ligne par élève et par année ; `PUT /api/students/[id]/fee`) : normal, réduit avec son montant par période, ou gratuit, et « dû à partir du ». Sans ligne : tarif normal depuis le début de l'année, ou depuis l'inscription pour un élève inscrit en cours d'année.
- **Calcul unique** dans `src/lib/fees.ts` (`yearFees`) : les règlements de l'année s'additionnent et couvrent les périodes dues dans l'ordre (un règlement partiel compte). Un élève est en retard quand la plus ancienne période impayée est due depuis 2 mois dus (le mois en cours compte ; juillet-août non). Gratuit : jamais relancé. Sans montant fixé : « Tarif non fixé », aucun impayé.
- Le même calcul sert au tableau de bord (admin, parent, élève), à la page Paiements (compteur, liste de relance avec contact du parent et reste dû, tableau « Situation des élèves ») et à la liste des élèves (statut). `GET /api/fees` pour la page.
- Un règlement prend le tarif de l'élève (gratuit = 0 €) ; le formulaire propose le montant d'une période.
- Montants en décimal (`Decimal(10,2)`), lus comme des nombres grâce à une extension du client Prisma (`src/lib/prisma.ts`, type `Tx` pour les transactions).
- Migration `20261222170000_fees` : reprend les données (un élève avec un règlement gratuit ou réduit garde ce tarif pour l'année, le dernier montant réduit). Vérifiée sur une base jetable.
- Le jeu de démonstration fixe 50 € par mois, Zeynep en tarif réduit à 30 €.
- Tests : `tests/unit/fees.test.ts`, `tests/api/fees.test.ts`, `e2e/fees.spec.ts` ; tests du tableau de bord, de la réinscription et des paiements adaptés.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
