# 015 - Recharger un pointage déjà enregistré

**Priorité :** P0 - Critique  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§4.2 : historique des présences et des retards par élève.

## État actuel

À l'ouverture d'un cours, `dashboard/attendance/page.tsx` initialise tous les élèves à « présent », même si un pointage existe. Un nouvel enregistrement efface donc absences et retards. Les erreurs d'enregistrement ne sont pas affichées.

## Spécification

- Charger les présences existantes de la séance avant l'affichage.
- Distinguer « pas encore pointé » de « présent » : ne rien présumer.
- Ne pas créer de séance en base simplement en ouvrant l'écran.

## Critères d'acceptation

- Rouvrir puis enregistrer sans changement ne modifie rien.
- Un élève non pointé est visible comme tel avant la clôture.

## Réalisation (21/12/2026)

- L'écran recharge le pointage enregistré et signale les élèves non pointés.
- La séance est créée à l'enregistrement, et non à l'ouverture.
- Erreurs de chargement et d'enregistrement affichées, dans les 5 langues.
- Parcours vérifié en navigateur, au format téléphone (`e2e/attendance.spec.ts`).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
