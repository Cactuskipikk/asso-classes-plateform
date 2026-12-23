# 053 - Permettre de réinitialiser un mot de passe oublié

**Priorité :** P2 - Normale  
**Taille :** M  
**Questions liées :** Q11 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **006** : Limiter les tentatives de connexion et d'inscription
- **029** : Envoyer les notifications par email

**Débloque :**
- Aucune

## Consigne d'origine

Absent du brief. §6 prévoit une connexion par email et mot de passe.

## État actuel

Aucun lien « mot de passe oublié » ni changement par l'utilisateur. Seul l'admin peut modifier le mot de passe d'un élève ou d'un professeur ; rien n'existe pour un parent.

## Spécification

- Lien envoyé par email, à usage unique et de courte durée.
- Réponse identique que le compte existe ou non.
- Changement du mot de passe depuis les paramètres, avec l'ancien.
- Pour un enfant, le parent peut définir un nouveau mot de passe (043).

## Critères d'acceptation

- Un parent retrouve l'accès sans l'aide de l'admin.
- Un lien utilisé ou expiré est refusé, et les anciennes sessions sont fermées.

## Remarques

**Bloquée par Q11** : ajout hors brief à valider.

## Débloquée (22/12/2026)

Réponse à Q11 (dépend aussi de 029) dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

Réponse à Q11 : lien par email, changement dans Paramètres, et le parent choisit le mot de passe de son enfant.

- Mot de passe oublié : lien « Mot de passe oublié ? » sur la page de connexion, page `/forgot-password`. La réponse est toujours la même, que le compte existe ou non. Un compte en attente ou refusé ne reçoit rien.
- Le lien (`/reset-password?token=…`) est valable 1 heure et ne sert qu'une fois. Seule l'empreinte du jeton est gardée en base (table `PasswordReset`, migration `20261222190000_password_resets`). Une fois servi, les autres liens du compte sont effacés. Les liens expirés sont supprimés par la tâche quotidienne `rate-limits`.
- Limites contre l'abus : 3 liens par heure et par compte, 20 par heure et par adresse IP.
- Nouveau mot de passe : mêmes règles qu'à l'inscription. Toutes les sessions ouvertes sont fermées (`sessionVersion`). Les essais de connexion ratés du compte sont remis à zéro.
- Changer son mot de passe : carte « Mot de passe » dans Paramètres, pour tous. Elle demande le mot de passe actuel ; les essais faux comptent comme des connexions ratées. Ensuite, on se reconnecte.
- Mot de passe de l'enfant : carte sur la fiche de l'enfant, pour son parent, une fois l'inscription acceptée (l'admin garde aussi ce droit).
- Email du lien en 5 langues, via Brevo (029). Textes `passwordReset.*`.
- Routes : `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `PUT /api/users/me/password`, `PUT /api/students/[id]/password`.
- Tests : `tests/api/password-reset.test.ts` (lien unique, expiré, limite par compte, compte en attente, sessions fermées, mot de passe actuel, enfant d'un autre parent refusé) et `e2e/password-reset.spec.ts` (de la connexion au nouveau mot de passe, puis changement dans Paramètres).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
