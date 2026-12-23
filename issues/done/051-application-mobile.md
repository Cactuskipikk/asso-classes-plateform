# 051 - Fournir l'accès mobile iOS et Android

**Priorité :** P1 - Haute  
**Taille :** L  
**Questions liées :** Q2 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **012** : Réparer « Mes cours » pour les professeurs et les élèves
- **013** : Permettre au professeur de remplir et clôturer une séance

**Débloque :**
- **030** : Envoyer les notifications push

## Consigne d'origine

§6 : « Application mobile (iOS + Android) + interface web pour l'administration ». §2 : mobile principal pour les professeurs, parents et élèves. §9 : le mode hors-ligne est hors périmètre.

## État actuel

Un site web adaptatif seulement : pas d'application, pas d'installation sur l'écran d'accueil.

## Spécification

À préciser après Q2. Deux voies :
- **Site installable (recommandé)** : icône, plein écran et push, avec une seule base de code. Sur iPhone, le push demande d'installer le site.
- **Application native** : présence dans les stores, mais second développement, comptes développeur et validations.
Dans les deux cas, soigner d'abord les écrans sur petit téléphone.

## Critères d'acceptation

- Les parcours §5.2, §5.4 et §5.5 sont réalisables sur un iPhone et un Android réels.
- L'installation est expliquée simplement aux familles.

## Remarques

**Bloquée par Q2**.

## Débloquée (22/12/2026)

Réponse à Q2 dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

Réponse à Q2 : site installable, une seule application.

- Manifeste (`src/app/manifest.ts`, servi en `/manifest.webmanifest`) : nom, plein écran (`standalone`), couleur, icônes 192 et 512 px, icône « maskable » pour Android (`public/icons/`, dessin `icon.svg`).
- iPhone : icône d'écran d'accueil (`apple-touch-icon`), mode plein écran et titre court (`appleWebApp` dans `src/app/layout.tsx`), couleur de la barre (`viewport.themeColor`).
- Service worker minimal (`public/sw.js`), enregistré à chaque page (`InstallRegister`) : rend le site installable et recevra les notifications push (030). Pas de mode hors ligne (brief §9).
- Expliquer l'installation aux familles : carte « Installer l'application » dans Paramètres (pour tous), avec les étapes iPhone et Android, l'appareil de la personne en premier, et le bouton « Installer » quand Android le propose ; bandeau sur l'accueil du tableau de bord, sur téléphone seulement, jusqu'à l'installation ou « Plus tard ». Textes en 5 langues (`install.*`).
- Test : `e2e/install.spec.ts` (manifeste, icônes, service worker actif, bandeau, étapes, « Plus tard » retenu).

Reste, hors du code : faire les parcours §5.2, §5.4 et §5.5 sur un iPhone et un Android réels, une fois le site en ligne en HTTPS (l'installation l'exige).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
