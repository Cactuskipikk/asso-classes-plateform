# 006 - Limiter les tentatives de connexion et d'inscription

**Priorité :** P0 - Critique  
**Taille :** M

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- **053** : Permettre de réinitialiser un mot de passe oublié

## Consigne d'origine

§7.1 : « rate limiting sur les endpoints d'authentification ».

## État actuel

Aucune limite. 15 échecs d'affilée suivis d'une connexion réussie ont été vérifiés.

## Spécification

- Limiter par compte et par adresse IP, sur la connexion et sur `/api/auth/register`. Valeur de départ : 5 échecs par compte en 15 minutes.
- Stocker les compteurs en base : la mémoire du serveur n'est pas fiable sur un hébergement sans serveur permanent.
- Garder une limite par IP assez large : plusieurs familles peuvent partager le Wi-Fi du centre.
- Message identique que le compte existe ou non.

## Critères d'acceptation

- Au-delà du seuil, même le bon mot de passe est refusé jusqu'à la fin du délai, avec un message clair et traduit.
- Une connexion réussie remet le compteur du compte à zéro.

## Réalisation (21/12/2026)

- 5 échecs par compte en 15 minutes, 50 par adresse. Inscription : 30 envois par adresse et par heure.
- Compteurs en base (table `RateLimit`), sans email ni adresse IP en clair. Une connexion réussie remet le compteur du compte à zéro.
- Même réponse que le compte existe ou non. Les requêtes simultanées ne contournent pas la limite.
- Limite connue : quelqu'un qui connaît un email peut bloquer ce compte 15 minutes.
- Tests : `tests/api/sign-in.test.ts` et `e2e/registration.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
