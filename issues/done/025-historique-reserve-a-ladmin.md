# 025 - Réserver l'historique des années passées à l'admin

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **002** : Limiter chaque rôle aux données qui le concernent
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro

**Débloque :**
- Aucune

## Consigne d'origine

§4.13 : « L'historique des années précédentes est consultable uniquement par l'admin. »

## État actuel

Un parent voit encore les présences de l'année passée (confirmé). L'admin, lui, n'a pas de sélecteur d'année.

## Spécification

- Filtrer par année active toutes les réponses destinées aux professeurs, parents et élèves.
- Donner à l'admin un sélecteur d'année sur élèves, présences, paiements, réunions, rapports et exports, avec un bandeau « année archivée ».

## Critères d'acceptation

- Aucune donnée d'une année close n'est renvoyée aux non-admins, même par un appel direct à l'API.
- L'admin peut exporter une année passée.

## Réalisation

- **Règle centrale** : dans [access.ts](../../implementation/src/lib/access.ts), classes, cours et séances visibles par un professeur, un parent ou un élève sont limités à l'année active. Les compteurs, la progression, les paiements et l'historique de présences de la fiche élève aussi.
- **Paramètre `schoolYearId`** ([school-year.ts](../../implementation/src/lib/school-year.ts), `viewedYear`) : pris en compte seulement pour l'admin. Un parent ou un élève qui le passe à la main reçoit quand même l'année active.
- **Sélecteur d'année** ([year-picker.tsx](../../implementation/src/components/dashboard/year-picker.tsx)) sur élèves, présences, paiements, réunions et rapports, visible par l'admin dès qu'il existe deux années. Bandeau « Année clôturée : consultation seulement » sur une année close.
- **Exports Excel et PowerPoint** de l'année choisie. Pour une année close, l'export liste les élèves de cette année avec la classe qu'ils avaient (table `StudentYear` de 024). Les présences et badges exportés sont limités à l'année.
- Le tableau de bord des familles et des professeurs ne montre plus de séances d'une année close.
- Tests : [history.test.ts](../../implementation/tests/api/history.test.ts) (5 cas, dont l'export d'une année close), e2e du sélecteur dans [settings.spec.ts](../../implementation/e2e/settings.spec.ts).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
