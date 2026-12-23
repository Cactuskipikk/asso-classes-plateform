# 050 - Compléter la protection CSRF et les en-têtes de sécurité

**Priorité :** P1 - Haute  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§7.1 : « protection CSRF, validation des entrées côté serveur ».

## État actuel

NextAuth protège ses propres routes. Les autres n'ont pas de contrôle explicite et dépendent du réglage du cookie. Aucun en-tête de sécurité n'est défini dans `next.config.ts`. La validation des entrées avec Zod est en place.

## Spécification

- Vérifier l'origine des requêtes qui modifient des données, à un seul endroit.
- Ajouter les en-têtes : politique de contenu, protection contre l'intégration dans une page tierce, HSTS en production.
- Répondre 400, et non 500, à un JSON invalide.

## Critères d'acceptation

- Une modification envoyée depuis un autre site est refusée.
- Connexion, exports et graphiques fonctionnent avec ces en-têtes.

## Réalisation (21/12/2026)

- `src/middleware.ts` refuse (403) toute modification envoyée à l'API depuis un autre site, d'après `Sec-Fetch-Site` ou `Origin` (`src/lib/same-origin.ts`).
- En-têtes dans `next.config.ts` : interdiction d'afficher l'application dans un autre site, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS en production.
- La politique de contenu se limite à ce qui ne gêne pas Next.js (cadres, `base-uri`, formulaires, objets). Restreindre aussi les scripts demanderait des nonces : à prévoir plus tard si besoin.
- Un JSON invalide reçoit 400 au lieu de 500, pour toutes les routes (`serverError`).
- Tests : `tests/unit/same-origin.test.ts`, `e2e/security.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
