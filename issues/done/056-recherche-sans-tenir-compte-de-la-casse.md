# 056 - Rendre la recherche d'élèves tolérante

**Priorité :** P3 - Basse  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§2 : l'admin gère environ 130 élèves au quotidien.

## État actuel

La recherche tient compte des majuscules : « Yusuf » donne 1 résultat, « yusuf » aucun (confirmé). C'est une conséquence du passage de SQLite à PostgreSQL.

## Spécification

- Ignorer majuscules et accents, et accepter « prénom nom » dans les deux sens.
- Éviter un appel à chaque lettre, et revenir à la première page quand la recherche change.

## Critères d'acceptation

- « yusuf », « YUSUF » et « ozturk yusuf » trouvent le même élève.

## Réalisation (22/12/2026)

- `src/lib/search.ts` : `fold()` (sans majuscules ni accents) et `matchesSearch()` (chaque mot tapé doit se trouver dans le prénom, le nom ou l'email, dans n'importe quel ordre). Repris par l'éditeur de séance, qui avait déjà sa propre version.
- `/api/students?search=` : filtre en JavaScript après la lecture (environ 130 élèves), pour ne pas dépendre de l'extension PostgreSQL `unaccent`.
- Page Élèves : la recherche filtre la liste déjà chargée, sans appel au serveur à chaque lettre (un délai d'attente devient inutile) ; retour à la page 1 quand la recherche change.
- Tests : `tests/unit/search.test.ts`, `tests/api/student-search.test.ts`, `e2e/student-search.spec.ts` (« yusuf », « YUSUF », « öztürk yusuf »).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
