# 035 - Corriger l'alerte après 3 absences consécutives

**Priorité :** P2 - Normale  
**Taille :** S

## Dépendances

**Dépend de :**
- **028** : Centraliser la création et l'envoi des notifications

**Débloque :**
- Aucune

## Consigne d'origine

§4.2 : alerte automatique aux parents : « Votre enfant a été absent plusieurs fois de suite, veuillez nous en informer de la raison. »

## État actuel

L'alerte est créée dans l'application, mais avec un autre texte, en français seulement. Elle part aussi à l'élève. Si l'absence est corrigée, l'alerte reste.

Depuis 028, l'alerte passe par `notify()` : une seule alerte par série d'absences, même si le pointage est enregistré plusieurs fois. Le reste de cette issue reste à faire.

## Spécification

- Utiliser le texte du brief, traduit, en précisant le prénom de l'enfant.
- Destinataire : le parent. L'admin garde l'alerte sur son tableau de bord.
- Une alerte par série d'absences, et non une par semaine.
- Ne compter que les séances réellement tenues.

## Critères d'acceptation

- 3 absences : une alerte. 4e absence : pas de doublon. Un retour puis 3 nouvelles absences : nouvelle alerte.

## Réalisation (22/12/2026)

- Calcul unique de la série d'absences dans `src/lib/absences.ts` (`currentAbsenceRun`, `checkConsecutiveAbsences`), utilisé par le pointage, l'annulation d'une séance et le tableau de bord. Il remplace les deux calculs qui existaient (`api-utils.ts` et `api/dashboard`).
- Une série = les séances tenues manquées depuis la dernière présence. Une séance annulée ne compte pas et n'interrompt pas la série.
- La clé anti-doublon désigne la **première** séance de la série. Avant, elle désignait la dernière, et une 4e absence envoyait une deuxième alerte.
- Destinataire : le parent seulement (plus l'élève). Un élève sans parent ou désactivé n'envoie rien ; l'admin le voit sur son tableau de bord, qui indique maintenant le nombre réel d'absences de suite.
- Texte du brief, avec le prénom de l'enfant : « Votre enfant {name} a été absent plusieurs fois de suite. Merci de nous en indiquer la raison. » Traduit dans les 5 langues (à relire, voir 044).
- Correction : si un pointage corrigé ou une séance annulée casse la série, l'alerte est retirée. Une ancienne alerte encore valable (série terminée par un retour) reste.
- Tests : `tests/api/rules.test.ts` (3e absence, 4e sans doublon, retour puis nouvelle série, correction, séance annulée, tableau de bord) et `tests/api/notifications.test.ts`. 180 tests API, 21 tests de bout en bout.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
