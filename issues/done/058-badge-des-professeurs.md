# 058 - Faire badger les professeurs à leur arrivée

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- **013** : Permettre au professeur de remplir et clôturer une séance
- **014** : Fiabiliser le calcul automatique des retards
- **016** : Gérer les remplacements de bout en bout

**Débloque :**
- Aucune

## Consigne d'origine

§4.2 : « Le retard est calculé automatiquement : différence entre l'heure de début du cours et l'heure de pointage. »

Décision du 21/12/2026 : c'est le professeur qui badge. Pour les élèves, il note seulement présent ou absent. Cette décision remplace la lecture du brief retenue en 014, où le retard était calculé pour chaque élève.

## Spécification

- Sur l'écran de séance, le professeur badge en un appui. L'heure est celle du serveur, pas celle du téléphone.
- Badge possible le jour du cours, jusqu'à l'heure de fin. Limite confirmée le 21/12/2026 : ensuite, seul l'admin saisit l'heure. Un seul badge par séance, que le professeur ne peut pas modifier.
- Le remplaçant affecté badge à la place du titulaire.
- Tolérance de 10 minutes, réglable (Q13). Au-delà, le retard compte depuis le début du cours.
- L'admin peut corriger ou effacer un badge, par exemple s'il a été oublié.
- Élèves : présent ou absent, avec un bouton « Tous présents ».

## Critères d'acceptation

- 09:10 pour un cours à 09:00 : à l'heure. 09:11 : 11 minutes de retard.
- Deux appuis rapides ne créent qu'un badge.
- L'admin voit le nombre et le total des retards de chaque professeur.

## Réalisation (21/12/2026)

- Migration `teacher_check_in` : heure du badge, auteur et minutes de retard sur la séance.
- `POST /api/sessions/[id]/check-in` (professeur ou remplaçant), `PUT` (admin, correction).
- Écran « Enseignants » : colonne « Retards ». Export Excel : feuille « Teacher arrivals », sans retard pour les élèves.
- Les écrans élèves, parents et admin n'affichent plus de retard d'élève. Les colonnes `arrivalTime` et `lateMinutes` d'`Attendance` restent en base, inutilisées.
- Tests : `tests/api/check-in.test.ts`, `e2e/attendance.spec.ts`, `e2e/substitution.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
