# 013 - Permettre au professeur de remplir et clôturer une séance

**Priorité :** P0 - Critique  
**Taille :** L

## Dépendances

**Dépend de :**
- **012** : Réparer « Mes cours » pour les professeurs et les élèves

**Débloque :**
- **020** : Définir et afficher le niveau de l'élève
- **039** : Compléter le rapport PowerPoint
- **042** : Compléter le suivi par enfant dans l'espace parent
- **051** : Fournir l'accès mobile iOS et Android

## Consigne d'origine

§5.2 : le professeur « note le contenu du cours abordé », « évalue le niveau de chaque élève », « saisit les devoirs pour la semaine suivante », puis « valide et ferme le cours ».

## État actuel

`PUT /api/sessions/[id]` accepte contenu, devoirs et statut `COMPLETED`, mais aucun écran ne l'utilise. L'espace parent reste donc sans devoirs, et le PowerPoint, qui ne lit que les cours clôturés, reste vide.

## Spécification

- Un écran unique « séance du jour » : présences, contenu, progression des élèves, devoirs, puis clôture.
- Utilisable d'une main sur téléphone, avec enregistrement étape par étape pour ne rien perdre.
- À la clôture, signaler ce qui manque (présences ou contenu).
- Après clôture, la correction reste possible pour le professeur et l'admin.
- L'admin accède au même écran pour toutes les séances. Décision du 21/12/2026 : il consulte les présences, mais seuls le professeur du cours et son remplaçant pointent.

## Critères d'acceptation

- Un professeur réalise tout le parcours §5.2 sans quitter l'écran.
- Contenu et devoirs apparaissent chez l'élève et le parent.
- Une séance annulée ne peut être ni pointée ni clôturée.
- Le parcours complet est testé en navigateur (suite de 010).

## Remarques

Le « niveau de l'élève » attend l'issue 020. Livrer sans l'attendre, avec la liste d'apprentissage par cœur.

## Réalisation (21/12/2026)

- Écran unique : présences, progression, contenu, devoirs, clôture. Un seul bouton d'enregistrement, toujours visible, et un avertissement si l'on quitte sans enregistrer.
- « Tous présents à l'heure » pointe en un appui les élèves restants ; on corrige ensuite les retards.
- « Appeler le parent » compose le numéro.
- La clôture signale ce qui manque. La correction reste possible ensuite. Une séance annulée est refusée.
- Le niveau de l'élève attend 020.
- Tests : `tests/api/teaching.test.ts` et `e2e/attendance.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
