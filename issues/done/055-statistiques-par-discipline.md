# 055 - Filtrer statistiques et rapports par discipline

**Priorité :** P3 - Basse  
**Taille :** S

## Dépendances

**Dépend de :**
- **040** : Fiabiliser l'export Excel et la page Rapports

**Débloque :**
- Aucune

## Consigne d'origine

§3.3 : les disciplines permettent « de filtrer et d'organiser les statistiques et les rapports par discipline ».

## État actuel

Aucun filtre par discipline sur le tableau de bord, la page Rapports ou les exports.

## Spécification

- Filtre par discipline sur la page Rapports, repris dans les deux exports.
- Traiter les cours collectifs dans une catégorie à part.
- Couleurs calculées pour toute discipline, au lieu de trois noms fixés dans le code.

## Critères d'acceptation

- La somme des disciplines et des cours collectifs correspond au total.

## Réalisation (22/12/2026)

- Filtre `?discipline=<id>` ou `?discipline=collective` (`reportFilter`, `coursesWhere` dans `src/lib/reports.ts`). Un cours appartient à une seule partie : la discipline de sa classe, ou « Cours collectifs ». Les totaux des parties s'additionnent donc exactement au total.
- `buildYearReport` le prend en compte : séances, présences, heures des élèves et des professeurs. Élèves d'une discipline : ceux de ses classes et ceux venus à ses cours ; pour les cours collectifs : ceux qui y sont venus.
- Page Rapports : sélecteur « Discipline » (toutes, chaque discipline, cours collectifs) à côté de l'année. Les totaux, graphiques et les deux exports suivent le même choix.
- Excel : feuilles limitées à la partie choisie (cours, séances, présences, arrivées, élèves concernés et leurs paiements et progression) ; la Synthèse indique la discipline ; le nom du fichier aussi. PowerPoint : la discipline figure sur la première diapositive et dans le nom du fichier.
- Couleurs : chaque discipline reçoit une couleur stable calculée depuis son nom, parmi 10 (au lieu de trois noms fixés dans le code) ; les cours collectifs gardent leur couleur à part.
- Tests : un cas dans `tests/api/reports.test.ts` (somme des deux disciplines et des cours collectifs égale au total pour les 4 totaux ; Excel et PowerPoint filtrés), `e2e/exports.spec.ts` (choix « Cours collectifs » appliqué à l'écran et à l'export). 253 tests API et unitaires, 31 de bout en bout.

Non fait : le tableau de bord n'a pas de filtre par discipline (la spécification le limite à la page Rapports et aux exports).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
