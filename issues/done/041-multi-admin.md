# 041 - Permettre plusieurs administrateurs

**Priorité :** P2 - Normale  
**Taille :** M

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **005** : Faire expirer et révoquer les sessions

**Débloque :**
- Aucune

## Consigne d'origine

§8 et §10 : « un admin peut accorder les droits d'administration à un autre utilisateur (multi-admin) ».

## État actuel

Aucun écran ni route ne permet de changer un rôle. Un utilisateur n'a qu'un seul rôle.

## Spécification

- Ajouter le droit d'administration en plus du rôle : un professeur nommé admin garde ses cours.
- Réservé aux comptes adultes, avec confirmation.
- Interdire le retrait du dernier admin.
- Conserver qui a accordé ou retiré le droit, et quand.

## Critères d'acceptation

- Un professeur admin accède aux deux espaces.
- Le retrait du droit prend effet dès la requête suivante (005).

## Remarques

Cumul des rôles confirmé le 22/12/2026 (Q15).

## Réalisation (22/12/2026)

- Cumul des rôles (Q15) : champ `isAdmin` sur le compte, en plus du rôle. Un compte « ADMIN » reste administrateur par nature.
- **Espace actif** : un professeur ou un parent avec les droits passe de son espace à l'espace admin par un bouton du menu latéral (« Passer à l'espace admin » / « Revenir à mon espace »). Dans chaque espace, l'application le traite exactement comme ce rôle : les 89 vérifications de rôle existantes restent inchangées. Calcul dans `src/lib/admin-rights.ts` (`effectiveRole`), appliqué à chaque requête par `refreshSessionToken` : un retrait ferme l'espace admin dès la requête suivante. La connexion ouvre toujours l'espace propre.
- API : `GET /api/admins` (admins, comptes adultes éligibles, historique des 20 derniers changements) et `PUT /api/users/[id]/admin-rights` (`{ granted, confirm: true }`). Réservé aux comptes professeur et parent actifs (`adults_only`). Retrait du dernier admin refusé (`last_admin`, 409), sous verrou PostgreSQL pour que deux retraits simultanés ne passent pas tous les deux.
- Historique : table `AdminRightChange` (qui, par qui, accordé ou retiré, quand). Migration `20261222120000_admin_rights`.
- Écran : carte « Administrateurs » dans Paramètres, avec confirmation dans une boîte de dialogue.
- Les notifications destinées au bureau (`activeAdminIds`) atteignent aussi les professeurs et parents admins. `/api/users/me` renvoie le rôle de l'espace utilisé.
- En plus : rôles traduits dans le menu latéral (espace de noms `roles`), au lieu de « ADMIN » brut (044).
- Tests : `tests/api/admin-rights.test.ts` (confirmation, droits, comptes adultes, dernier admin, espaces, retrait immédiat) ; `e2e/admin-rights.spec.ts` (attribution dans Paramètres, aller-retour entre les espaces sur téléphone, retrait). 198 tests API, 23 tests de bout en bout.
- Non traité : désactiver le compte du seul admin restant n'est pas bloqué (déjà le cas avant).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
