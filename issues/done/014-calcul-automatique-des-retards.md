# 014 - Fiabiliser le calcul automatique des retards

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **017** : Générer les séances de l'année scolaire
- **031** : Exécuter des tâches planifiées
- **054** : Recentrer le tableau de bord admin sur la journée

## Consigne d'origine

§4.2 : « Le retard est calculé automatiquement : différence entre l'heure de début du cours et l'heure de pointage. »

## État actuel

- L'heure d'arrivée est saisie à la main, et n'est pas enregistrée pour un élève marqué « présent ».
- `calculateLateMinutes` utilise le fuseau du serveur. Avec un serveur en UTC, une arrivée à 9 h 20 (heure de Paris) pour un cours à 9 h donne « présent, 0 minute » (confirmé).
- « En retard » sans heure saisie est enregistré avec 0 minute.

## Spécification

- Calculer avec le fuseau du centre (Europe/Paris, configurable), heure d'été comprise.
- Un appui sur l'élève enregistre l'heure du moment ; le serveur en déduit présent ou en retard.
- Garder une correction manuelle de l'heure pour un pointage fait après coup.
- Vérifier au même endroit les calculs de « jour du cours » et de « cours du jour », qui dépendent aussi du fuseau.

## Critères d'acceptation

- Même résultat avec un serveur en UTC ou à Paris, en été comme en hiver.
- 9 h 20 pour un cours à 9 h donne 20 minutes de retard.
- Le total des minutes de retard par élève est consultable.

## Mise à jour (21/12/2026)

Le retard n'est plus calculé pour les élèves mais pour les professeurs, qui badgent : voir 058. Le calcul dans le fuseau du centre et la tolérance sont repris tels quels.

## Réalisation (21/12/2026)

- Calculs de jour et d'heure réunis dans `src/lib/center-time.ts` (Europe/Paris, modifiable par `NEXT_PUBLIC_CENTER_TIMEZONE`).
- Un appui sur « Présent » enregistre l'heure ; le serveur en déduit présent ou en retard. L'heure reste modifiable.
- Pointage fait après la fin du cours : l'heure de début est proposée, car l'heure réelle est inconnue. Le brief ne prévoit pas ce cas. 
- Tolérance de 10 minutes (Q13), réglable de 0 à 60 par l'admin dans les paramètres. À 10 minutes pile, l'élève est à l'heure ; à 11, il a 11 minutes de retard. Changer le réglage ne modifie pas les présences déjà enregistrées. Cette règle remplace celle du brief, qui n'a pas de tolérance.
- Total des minutes de retard dans la liste des élèves, détail par séance dans la fiche enfant.
- Les retards déjà enregistrés avec un mauvais fuseau ne sont pas recalculés.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
