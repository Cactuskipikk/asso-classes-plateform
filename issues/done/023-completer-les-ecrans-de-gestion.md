# 023 - Compléter les écrans de gestion admin

**Priorité :** P3 - Basse  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§3.3 : disciplines « configurables par l'admin ». §4.5 : « L'admin gère une liste de salles disponibles. »

## État actuel

- Classes, salles et paiements : l'écran permet l'ajout, mais ni modification ni suppression, alors que l'API existe.
- Cours : ajout et suppression, pas de modification.
- Disciplines : ajout seulement, sans API de modification.

## Spécification

- Ajouter modification et désactivation ou suppression, avec confirmation.
- Refuser de désactiver une salle ou une classe encore utilisée, en indiquant par quoi. Refuser la suppression d'une discipline utilisée.
- Une salle désactivée conserve son nom unique : proposer de la réactiver plutôt que d'afficher une erreur.

## Critères d'acceptation

- L'admin corrige une erreur de saisie sur chacun de ces éléments sans toucher à la base.

## Réalisation (22/12/2026)

- **Salles** : modification (nom, capacité, qui peut être vidée) et désactivation confirmée. Refus tant qu'un cours d'une année non clôturée l'utilise (`in_use`, avec le nombre de cours). Ajouter une salle au nom d'une salle désactivée propose de la réactiver (`room_inactive`).
- **Classes** : modification et désactivation depuis la fiche de la classe. Désactivation refusée tant qu'elle a des élèves actifs ou des cours. Le schéma de modification ne permet plus de changer l'année ni de désactiver en contournant ce contrôle ; tranche d'âge obligatoire pour une classe par âge ; discipline vérifiée.
- **Disciplines** : nouvelle API `PUT`/`DELETE /api/disciplines/[id]`, carte dédiée dans Paramètres (renommer en ligne, supprimer). Suppression refusée si une classe, même archivée, l'utilise.
- **Paiements** : colonne d'actions (modifier, supprimer avec rappel du montant et de la date). Une correction peut vider la note.
- **Cours** : bouton « Modifier » dans la fiche du cours (contrôle des conflits de 019 inchangé) ; la suppression passe par une vraie boîte de confirmation au lieu de `confirm()`.
- Noms en double : `name_taken` (409) pour salles et disciplines, avec un message clair. Contrôles d'usage dans `src/lib/usage.ts` ; boîte de confirmation partagée `ConfirmDialog`.
- Textes ajoutés dans les 5 langues (voir 044).
- Tests : `tests/api/management.test.ts` (10 cas), `e2e/management.spec.ts` (salle corrigée puis désactivée, refus pour une salle utilisée, discipline renommée puis supprimée, paiement corrigé). 208 tests API, 24 tests de bout en bout.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
