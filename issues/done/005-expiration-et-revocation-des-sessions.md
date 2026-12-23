# 005 - Faire expirer et révoquer les sessions

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **041** : Permettre plusieurs administrateurs

## Consigne d'origine

§7.1 : « tokens JWT avec expiration (ex : 24h), refresh token pour le renouvellement ».

## État actuel

- `src/lib/auth.ts` ne fixe aucune durée : c'est celle par défaut de NextAuth qui s'applique.
- Un élève désactivé garde l'accès à l'API avec sa session ouverte (confirmé). Le rôle inscrit dans le jeton n'est jamais relu.

## Spécification

- Fixer la durée de session à 24 h, avec renouvellement glissant pendant l'utilisation. Ce renouvellement tient lieu de refresh token : ne pas construire un second mécanisme.
- Revérifier en base que le compte est actif et que son rôle n'a pas changé.
- Invalider les sessions après un changement de mot de passe (par exemple avec un numéro de version sur `User`).

## Critères d'acceptation

- Compte désactivé ou mot de passe changé : la requête suivante renvoie 401.
- Session inactive plus de 24 h : reconnexion demandée.

## Réalisation (21/12/2026)

- Session de 24 h, prolongée par l'utilisation.
- Chaque requête relit en base l'état du compte, son rôle et sa version de session (`src/lib/session-token.ts`).
- Changer un mot de passe ou désactiver un compte ferme ses sessions.
- Migration `add_session_version`. Au déploiement, tous les utilisateurs devront se reconnecter une fois.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
