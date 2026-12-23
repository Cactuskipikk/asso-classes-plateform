# 009 - Traiter les vulnérabilités des dépendances

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **010** : Mettre en place les tests et la vérification automatique

**Débloque :**
- Aucune

## Consigne d'origine

§7.1 : protection contre les attaques courantes.

## État actuel

`npm audit --omit=dev` signale 26 vulnérabilités (4 critiques, 13 élevées, 9 modérées) au 21/12/2026. Leur exploitabilité dans ce projet n'a pas été étudiée.

## Spécification

- Relancer l'audit et classer les alertes selon leur usage réel dans l'application.
- Commencer par les mises à jour compatibles, notamment Next.js et NextAuth.
- Ne pas lancer `npm audit fix --force` à l'aveugle : il propose par exemple de revenir à une très ancienne version d'ExcelJS.

## Critères d'acceptation

- Plus aucune vulnérabilité critique ou élevée exploitable ; les exceptions sont justifiées par écrit.
- Compilation, tests et exports Excel/PowerPoint validés.

## Réalisation (21/12/2026)

`npm audit --omit=dev` : **21 alertes (4 critiques, 13 élevées, 4 modérées) → 2 restantes (élevées, non exploitables ici, justifiées ci-dessous)**.

- **Mises à jour compatibles** : Next.js 15.5.19 → 15.5.31 (critiques), NextAuth beta.31 → beta.32 et `@auth/core` 0.41.3 (critiques), `@auth/prisma-adapter` 2.11.3, PostCSS 8.5.35, plus les dépendances indirectes (brace-expansion, nanoid, semver, source-map-js, postcss-selector-parser).
- **next-intl 3 → 4.17.4** (redirection ouverte, pollution de prototype) : aucune modification de code nécessaire, sauf l'adoption de `hasLocale` : une langue inconnue (`/xx/login`) renvoie 404.
- **`overrides`** dans `package.json` : uuid 11 et unzipper 0.12.5 sous exceljs ; PostCSS 8.5.35 et sharp 0.35.6 sous Next ; effect 3.22.6 et deepmerge-ts 8 sous `@prisma/config`. exceljs est déclaré `serverExternalPackages` dans `next.config.ts`, sinon unzipper 0.12 casse la compilation.
- **Taille des requêtes** : toute écriture sur l'API de plus de 256 Ko est refusée (413) par le middleware.
- `npm audit fix --force` n'a pas été utilisé. `npm audit fix --omit=dev` a été écarté : il rétrogradait Prisma en 6.12.0.

### Exceptions justifiées

| Paquet | Gravité | Pourquoi ce n'est pas exploitable ici | Pour la lever |
|---|---|---|---|
| zod 3.25 (GHSA-mrhx-c7xc-m3w5) | élevée | Épuisement mémoire sur des tableaux énormes. Les requêtes de plus de 256 Ko sont refusées avant zod (413). À l'hébergement (Q1), limiter aussi la taille côté proxy, y compris sans `Content-Length` (noté dans `implementation/DEPLOYMENT.md`). | Passer à zod 4 (changement majeur : messages d'erreur et `flatten` à adapter). |
| image-size 1.2 via pptxgenjs | élevée | Boucle infinie en lisant certaines images. L'export PowerPoint n'insère aucune image, et aucun envoi d'image n'existe. | Attendre une version de pptxgenjs compatible avec image-size 2. |

### Vérifications

tsc, lint, 153 tests Vitest, compilation de production, 20 tests e2e (dont exports Excel et PowerPoint téléchargés sur le serveur construit, refus 413, langue inconnue), schéma sans dérive, `prisma generate` en 6.19.3.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
