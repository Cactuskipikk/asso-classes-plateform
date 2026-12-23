# 042 - Compléter le suivi par enfant dans l'espace parent

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **013** : Permettre au professeur de remplir et clôturer une séance

**Débloque :**
- Aucune

## Consigne d'origine

§4.11 : niveau actuel, appris cette semaine, devoirs pour la semaine suivante, compteur. §5.5 : le parent « sélectionne l'enfant concerné ».

## État actuel

- « Appris cette semaine » affiche les mêmes séances pour tous les enfants d'une famille.
- Les séances sont associées par nom et prénom, et non par identifiant.
- Devoirs et contenus viennent des présences : un enfant pas encore pointé ne voit pas ses devoirs.
- La semaine commence le dimanche.

## Spécification

- Charger séances, contenus et devoirs selon la classe de l'enfant, pointé ou non.
- Séparer strictement chaque enfant, par identifiant.
- Afficher les devoirs à venir avec leur échéance, et la semaine du lundi au dimanche.
- Appliquer la même logique au tableau de bord élève.

## Critères d'acceptation

- Deux enfants de classes différentes voient chacun leurs contenus.
- Un enfant absent voit quand même les devoirs donnés.

## Remarques

Le « niveau actuel » sera ajouté par 020.

## Réalisation

- **Route de suivi** `GET /api/students/{id}/follow-up` ([route.ts](../../implementation/src/app/api/students/[id]/follow-up/route.ts)) : séances des cours de l'enfant (sa classe et les cours collectifs, année active), qu'il ait été pointé ou non. Séances annulées exclues. Accès contrôlé par `canAccessStudent`.
  - `week` : séances de la semaine, du lundi au dimanche (heure du centre).
  - `recent` : 20 dernières séances avec contenu ou devoirs.
  - `homework` : dernier devoir de chaque cours, à rendre à la séance suivante (échéance affichée). Sans séance suivante (vacances, fin d'année), il reste affiché une semaine.
- **Écrans** ([child-follow-up.tsx](../../implementation/src/components/dashboard/child-follow-up.tsx)) : carte de chaque enfant du tableau de bord parent, onglets « Cours » et « Devoirs » de la fiche enfant, carte « Ma semaine » du tableau de bord élève.
- Présences récentes du tableau de bord parent : rapprochées par identifiant, plus par nom.
- Les semaines commencent le lundi partout (`weekOf`, `getWeekStart`).
- Tests : [follow-up.test.ts](../../implementation/tests/api/follow-up.test.ts) (6 cas), e2e [parent.spec.ts](../../implementation/e2e/parent.spec.ts).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
