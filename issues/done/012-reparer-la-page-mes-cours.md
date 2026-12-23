# 012 - Réparer « Mes cours » pour les professeurs et les élèves

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- **002** : Limiter chaque rôle aux données qui le concernent

**Débloque :**
- **013** : Permettre au professeur de remplir et clôturer une séance
- **016** : Gérer les remplacements de bout en bout
- **018** : Rendre les cours collectifs réellement collectifs
- **051** : Fournir l'accès mobile iOS et Android

## Consigne d'origine

§5.2 : « Le professeur ouvre l'application et accède à son cours du jour. » §2 : l'élève voit « ses cours suivis ».

## État actuel

- `dashboard/courses/page.tsx` charge ensemble cours, classes, professeurs et salles. Or `/api/teachers` renvoie 403 aux non-admins : tout le chargement échoue et le planning reste vide.
- Les boutons d'ajout et de suppression sont affichés à tous les rôles.
- La grille ne connaît que 8 horaires fixes : un cours à 12 h, 13 h ou après 18 h n'apparaît pas.

## Spécification

- Ne charger que les données utiles au rôle, et réserver les actions de gestion à l'admin.
- Professeur : ses cours, y compris les remplacements (016). Élève : les cours de sa classe et les cours collectifs (018).
- Construire la grille à partir des horaires réels, avec une vue en liste lisible sur téléphone.

## Critères d'acceptation

- Chaque rôle voit ses cours et seulement les actions permises.
- Un cours à 12 h 30 ou 19 h est visible.

## Réalisation (21/12/2026)

- Chaque rôle ne charge que ses données ; les boutons de gestion sont réservés à l'admin.
- Grille construite sur les horaires réels (lundi en premier), liste sur téléphone, erreurs affichées avec un bouton pour réessayer.
- Lien « Ouvrir la séance » pour le professeur.
- Les remplacements (016) et les cours collectifs (018) restent à traiter dans leurs issues.
- Tests : `e2e/courses.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
