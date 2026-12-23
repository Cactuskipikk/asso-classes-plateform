# 043 - Permettre au parent de gérer les informations de ses enfants

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **002** : Limiter chaque rôle aux données qui le concernent
- **007** : Mettre les inscriptions en attente et les enregistrer en une fois

**Débloque :**
- Aucune

## Consigne d'origine

§7.2 : « le parent peut consulter et modifier les données personnelles de ses enfants à tout moment ». §10 : « C'est le parent qui crée les comptes enfants. »

## État actuel

La modification est réservée à l'admin (403 pour le parent, confirmé). Après l'inscription, aucun écran ne permet d'ajouter un enfant. « Paramètres » n'est pas dans le menu des parents.

## Spécification

- Fiche enfant modifiable : nom, prénom, genre, date de naissance, email, mot de passe.
- La classe, l'état d'inscription et le rattachement restent réservés à l'admin.
- Ajout d'un enfant, soumis à la validation de 007.
- Rendre les paramètres du compte accessibles depuis le menu de tous les rôles.

## Critères d'acceptation

- Un parent modifie seulement ses propres enfants.
- Envoyer `classId` par l'API n'a aucun effet ou est refusé.

## Réalisation

- **API** : `PUT /api/students/{id}` est ouvert au parent pour ses propres enfants (inscrits ou en attente, pas refusés), avec un schéma strict `childProfileSchema` : nom, prénom, genre, date de naissance, email, mot de passe. Envoyer `classId`, `parentId`, `active` ou `registrationStatus` est refusé (400). Un changement de mot de passe déconnecte l'enfant de ses autres appareils.
- **Ajout d'un enfant** : l'API existante (enfant créé « en attente », classe choisie par l'admin, notification REGISTRATION_SUBMITTED de 032). « Mes enfants » a un bouton « Ajouter un enfant » et une carte « En attente de validation » (`/api/students?withPending=1`, réservé au parent ; les autres écrans ne voient que les enfants inscrits).
- **Fiche enfant** : bouton « Modifier ses informations » ([child-form-dialog.tsx](../../implementation/src/components/dashboard/child-form-dialog.tsx)), messages d'erreur affichés dans la fenêtre (email déjà pris, hors ligne).
- **Menu** : « Paramètres » ajouté au menu des professeurs, parents et élèves.
- Tests : [child-profile.test.ts](../../implementation/tests/api/child-profile.test.ts) (4 cas), e2e dans [parent.spec.ts](../../implementation/e2e/parent.spec.ts).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
