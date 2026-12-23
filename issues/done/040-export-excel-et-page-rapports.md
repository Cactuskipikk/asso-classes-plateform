# 040 - Fiabiliser l'export Excel et la page Rapports

**Priorité :** P3 - Basse  
**Taille :** M

## Dépendances

**Dépend de :**
- **016** : Gérer les remplacements de bout en bout
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro

**Débloque :**
- **055** : Filtrer statistiques et rapports par discipline

## Consigne d'origine

§4.12 : « Extraction des données brutes (élèves, présences, paiements, etc.). »

## État actuel

- Les présences exportées couvrent toutes les années, contrairement aux paiements et à la progression.
- La page Rapports affiche des heures hebdomadaires prévues, pas les heures effectuées.
- Les en-têtes sont en anglais, et les durées sont enregistrées comme du texte.
- Un élève désactivé disparaît de l'export, paiements compris.

## Spécification

- Filtrer toutes les feuilles sur la même année.
- Ajouter professeurs, cours et séances.
- Utiliser de vrais nombres et dates, avec des en-têtes en français.
- Calculer les heures dans un module partagé avec 039.
- Neutraliser les textes commençant par `=`, `+`, `-` ou `@`.

## Critères d'acceptation

- Les totaux Excel, PowerPoint et écran sont identiques pour la même année.

## Remarque (22/12/2026)

Le module partagé existe depuis 039 : `buildYearReport` dans `src/lib/reports.ts` (séances tenues, présents par cours, heures par élève et par professeur réel). L'export Excel et la page Rapports doivent l'utiliser.

## Réalisation (22/12/2026)

- `buildYearReport` (`src/lib/reports.ts`) fournit maintenant aussi les totaux de l'année : séances tenues, présences d'élèves, heures suivies par les élèves, heures de cours données. L'écran, le PowerPoint (nouvelle diapositive « Synthèse de l'année ») et l'Excel (feuille « Synthèse ») les lisent au même endroit.
- Export Excel réécrit (`src/lib/excel-export.ts`, la route ne fait plus que l'envoyer) : 9 feuilles en français, toutes limitées à l'année affichée (Synthèse, Élèves, Cours, Séances, Présences, Arrivées des professeurs, Professeurs, Paiements, Progression). Ajout des professeurs (heures par mois, comme le PowerPoint), des cours et des séances (statut, tenue, remplaçant, motif d'annulation, présents). Vraies dates (format jj/mm/aaaa) et vrais nombres (heures, montants en €). Valeurs traduites (statuts, types de paiement, niveaux, genre).
- Élèves : tous ceux de l'année, désactivés compris (classe de l'année, historique, présences, paiements ou progression).
- Présences : seulement celles des séances tenues, comme dans les totaux ; une séance annulée n'y figure pas.
- Les textes saisis commençant par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot sont précédés d'une apostrophe (`safeText`).
- Page Rapports : quatre totaux en tête, heures **données** par professeur (remplaçants compris) au lieu des heures prévues, mois de l'année scolaire affichés dans la langue de l'utilisateur, taux de présence calculé sur les séances tenues. Sans année scolaire, la page et le tableau de bord n'affichent plus d'erreur.
- Tests : 4 cas dans `tests/api/reports.test.ts` (accès admin ; feuilles, en-têtes, nombres, dates et filtre d'année ; élève désactivé et formules neutralisées ; mêmes totaux à l'écran, dans l'Excel et le PowerPoint), anciens tests adaptés aux noms français, `e2e/exports.spec.ts` (totaux affichés). 234 tests API et unitaires, 29 de bout en bout.

Le jeu de démo a des séances datées de 2024 : les graphiques mensuels y restent vides. Exemple de fichier généré sur la démo : `export-exemple.xlsx` dans le dossier de travail de la session.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
