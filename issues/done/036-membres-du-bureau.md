# 036 - Gérer les vrais membres du bureau

**Priorité :** P2 - Normale  
**Taille :** M  
**Questions liées :** Q5 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- Aucune

## Consigne d'origine

§4.10 : « Suivi de la présence des 9 membres dirigeants aux réunions bimensuelles. »

## État actuel

L'écran prend les 9 premiers professeurs de la liste (`teachersData.slice(0, 9)`). Une personne du bureau qui n'est pas professeur ne peut pas être pointée.

## Spécification

À préciser après Q5. Proposition :
- Une liste de membres gérée par l'admin : nom, fonction, dates de mandat, lien facultatif avec un compte.
- Une réunion garde la liste des membres en fonction à sa date.
- Afficher le taux de présence de chaque membre.
- Ne pas figer le nombre 9 dans le code.

## Critères d'acceptation

- L'admin ajoute ou retire un membre sans modifier les réunions passées.
- Les présences déjà saisies sont conservées par la migration.

## Remarques

**Bloquée par Q5** (les membres ont-ils besoin d'un compte ?).

## Débloquée (22/12/2026)

Réponse à Q5 dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

Réponse à Q5 : une liste de noms gérée par l'admin, sans compte pour les membres.

- Nouveau modèle `BoardMember` : prénom, nom, fonction, début et fin de mandat, lien facultatif vers un compte existant (admin, professeur ou parent). Les présences (`BoardAttendance`) pointent désormais vers un membre, plus vers un compte.
- Migration `20261222200000_board_members` : chaque personne déjà pointée à une réunion devient un membre, liée à son compte. Son mandat commence à sa première réunion. Toutes les présences sont conservées (vérifié sur une base jetable).
- Une réunion montre les membres en fonction à sa date, plus ceux déjà pointés. Changer un mandat ne modifie donc pas une réunion passée. Le serveur refuse de pointer un membre hors mandat (`not_in_office`). Le nombre 9 n'est plus dans le code.
- Carte « Membres du bureau », sous les réunions : membres en fonction, puis anciens membres repliés. Pour chacun : fonction, mandat et présence aux réunions de l'année affichée (« 3 réunion(s) sur 4 » et un pourcentage, en rouge sous 50 %).
- Retirer un membre revient à indiquer la fin de son mandat. La suppression n'est possible que pour un membre jamais pointé, donc une erreur de saisie.
- Routes : `GET`/`POST /api/board-members`, `PUT`/`DELETE /api/board-members/[id]` (admin). Textes `boardMembers.*` en 5 langues.
- Seed : président et secrétaire liés à leur compte, une trésorière sans compte.
- Tests : `tests/api/board-members.test.ts` (bornes du mandat, droits, compte inconnu, dates inversées, pointage hors mandat refusé, présences gardées après la fin du mandat, taux de présence, suppression) et `e2e/board-members.spec.ts`.

À noter : si le compte lié est supprimé, le membre reste avec son nom. L'anonymisation d'un compte (047) ne touche pas non plus aux noms du bureau, qui sont une liste à part.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
