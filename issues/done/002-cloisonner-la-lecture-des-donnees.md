# 002 - Limiter chaque rôle aux données qui le concernent

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **004** : Limiter la modification de la progression aux élèves du professeur
- **012** : Réparer « Mes cours » pour les professeurs et les élèves
- **016** : Gérer les remplacements de bout en bout
- **025** : Réserver l'historique des années passées à l'admin
- **043** : Permettre au parent de gérer les informations de ses enfants

## Consigne d'origine

§2 : l'élève voit « sa progression, ses cours suivis, ses devoirs » ; le parent consulte « la progression de ses enfants ». §7.2 : minimisation, données de mineurs.

## État actuel

- `GET /api/classes/[id]` donne à tout utilisateur connecté la liste des élèves avec email, genre et date de naissance (confirmé avec un compte élève).
- `GET /api/sessions/[id]` ne contrôle que le rôle professeur : un parent ou un élève peut lire les présences de toute la classe.
- `GET /api/courses`, `GET /api/courses/[id]` et `/sessions` ne sont pas filtrés pour les parents et élèves, et exposent l'email des professeurs.
- `GET /api/progress` ne vérifie pas que l'élève est bien dans une classe du professeur.

## Spécification

- Élève : sa classe et ses propres données. Parent : les classes et données de ses enfants. Professeur : ses classes et les séances où il remplace. Admin : tout.
- Parents et élèves ne reçoivent jamais la liste nominative des autres élèves.
- Centraliser ces règles dans un module unique (`src/lib/`), réutilisé par toutes les routes, plutôt que de les recopier.

## Critères d'acceptation

- Chaque accès hors périmètre renvoie 403 ou une liste filtrée.
- La matrice rôle × route est couverte par des tests.

## Réalisation (21/12/2026)

- Règles de lecture centralisées dans `src/lib/access.ts`.
- Parents et élèves ne reçoivent plus les noms des camarades, ni l'email des professeurs.
- Les professeurs ne reçoivent plus les paiements. Ils gardent le téléphone et l'email des parents de leurs élèves (décision du 21/12/2026).
- Années scolaires et détail d'une salle : admin seulement.
- Matrice rôle × route testée dans `tests/api/access.test.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
