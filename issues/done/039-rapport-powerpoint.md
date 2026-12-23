# 039 - Compléter le rapport PowerPoint

**Priorité :** P2 - Normale  
**Taille :** M

## Dépendances

**Dépend de :**
- **013** : Permettre au professeur de remplir et clôturer une séance
- **016** : Gérer les remplacements de bout en bout

**Débloque :**
- Aucune

## Consigne d'origine

§4.12 : « nombre d'élèves présents par cours, par semaine, par mois », « nombre de cours suivis et nombre d'heures effectuées » par élève, « total des heures de cours effectuées chaque mois, par professeur ».

## État actuel

- La fréquentation donne un nombre de semaines, un nombre de mois et un taux moyen, pas le nombre de présents. Le calcul additionne des pourcentages : il peut dépasser 100 % avec plusieurs séances par mois.
- Les heures d'un remplaçant sont attribuées au titulaire.
- Environ 130 élèves sont placés dans un seul tableau.

## Spécification

- Nombre de présents par cours, détaillé par semaine et par mois, avec graphiques lisibles.
- Répartir les élèves sur plusieurs diapositives et inclure ceux qui ont 0 cours.
- Attribuer les heures à la personne qui a réellement assuré la séance.
- Mois dans l'ordre scolaire, de septembre à juin.

## Critères d'acceptation

- Les chiffres correspondent à un jeu de données calculé à la main.
- Avec 130 élèves, rien ne déborde des diapositives.

## Réalisation (22/12/2026)

- Calcul unique dans `src/lib/reports.ts` (`buildYearReport`), prêt à être repris par l'export Excel et la page Rapports (040).
- Séance comptée : non annulée, et clôturée, badgée par le professeur ou pointée. Un élève « en retard » (anciennes données) compte comme présent.
- Fréquentation : **nombre d'élèves présents** (et non plus des taux additionnés), par cours, par mois et par semaine (semaines du lundi, heure du centre). Un graphique en barres du centre par mois et par semaine, puis les tableaux détaillés.
- Élèves : tous les élèves de l'année, y compris ceux qui n'ont suivi aucun cours, triés par nom, avec classe, cours suivis et heures.
- Professeurs : les heures vont à la personne qui a réellement assuré la séance (le remplaçant s'il y en a un), par mois, avec un total.
- Mois dans l'ordre de l'année scolaire (de septembre à juin, tirés des dates de l'année).
- Mise en page 16:9 : tableaux découpés sur plusieurs diapositives avec l'en-tête répété (14 lignes, 9 quand les noms de cours peuvent prendre deux lignes ; cours par groupes de 6 colonnes pour le tableau par semaine). Nom de l'association repris de `config/association.json`.
- Tests : `tests/api/reports.test.ts` (chiffres calculés à la main : séance annulée, séance prévue, remplaçant, retard, élève sans cours ; 130 élèves sans débordement) ; `e2e/exports.spec.ts` enregistre un exemple dans `test-results/rapport.pptx`. 191 tests API, 22 tests de bout en bout.
- Non vérifié visuellement : pas de LibreOffice sur la machine. Ouvrir un rapport généré pour contrôler le rendu.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
