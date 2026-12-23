# 001 - Ne plus exposer les mots de passe hachés dans l'API

**Priorité :** P0 - Critique  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§7.1 : « les données sensibles (mots de passe, données personnelles) sont chiffrées » et §7.2 : « Minimisation des données ».

## État actuel

- `GET /api/students` renvoie le champ `password` de chaque élève aux admins, professeurs et parents : la requête utilise `include` sans retirer le champ (`src/app/api/students/route.ts`).
- `PUT /api/students/[id]` renvoie l'objet `parent` complet, mot de passe haché compris (`parent: true`).
- Les deux cas ont été confirmés par un appel réel.

## Spécification

- Configurer une omission globale de `password` dans le client Prisma (`omit`), et ne le lire explicitement que dans `src/lib/auth.ts`.
- Remplacer `parent: true` par un `select` limité (id, prénom, nom, email, téléphone).
- Relire toutes les routes qui renvoient un `User` ou une relation vers `User`.

## Critères d'acceptation

- Aucune réponse de l'API ne contient de clé `password`, à aucun niveau d'imbrication, pour les 4 rôles.
- La connexion fonctionne toujours.
- Un test automatique parcourt les réponses et échoue si `password` réapparaît (avec 010).

## Réalisation (21/12/2026)

- `src/lib/prisma.ts` omet `password` par défaut ; seule la connexion le lit.
- Le parent renvoyé avec un élève est limité à son identité et ses coordonnées.
- `tests/api/passwords.test.ts` contrôle les lectures des 4 rôles ainsi que l'ajout et la modification d'un élève. Il échoue si la correction est retirée.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
