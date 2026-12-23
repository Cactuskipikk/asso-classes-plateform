# 045 - Publier la politique de confidentialité et le registre

**Priorité :** P0 - Critique  
**Taille :** M  
**Questions liées :** Q10 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- Aucune

## Consigne d'origine

§7.2 : « case à cocher obligatoire + lien vers la politique de confidentialité » et « un registre des traitements de données est tenu par le responsable de l'association ».

## État actuel

La case existe, mais le lien `/privacy` mène à une erreur 404 (confirmé) : le parent accepte un texte inexistant.

## Spécification

- Page publique dans les 5 langues : responsable, données, finalités, durées, droits, contact, hébergeur.
- Version datée, enregistrée avec le consentement. Remplacer la version provisoire `2026-12-draft` (`src/lib/validations.ts`), et décider quoi faire des consentements déjà donnés.
- Modèle de registre des traitements à compléter par l'association, hors de l'application.
- Ne pas inventer d'information juridique : laisser un repère visible pour ce qui manque, et faire relire le texte.
- Signaler que des cours religieux peuvent révéler des convictions, donnée sensible au sens du RGPD.

## Critères d'acceptation

- La page s'ouvre sans connexion depuis le formulaire.
- L'association a validé le contenu avant publication.

## Remarques

Le texte a été laissé au choix du rédacteur (Q10). Il reste les informations que seule l'association connaît.

## Avancement (21/12/2026)

- Page publique `/privacy` dans les 5 langues, ouverte dans un nouvel onglet depuis l'inscription et accessible depuis la connexion.
- Accord explicite pour les données des enfants et les convictions religieuses. Version enregistrée : `2026-12-22` (paiements gardés 10 ans avec les noms, Q14).
- Registre à compléter : [docs/registre-des-traitements.md](../../docs/registre-des-traitements.md).
- **Reste à faire avant la mise en ligne :** remplir [config/association.json](../../implementation/config/association.json) (nom, adresse, responsable, contact, hébergeur ; mode d'emploi dans [DEPLOYMENT.md](../../implementation/DEPLOYMENT.md), section 2), faire relire le texte et les traductions. Tant qu'il manque une information, la page affiche « Version provisoire ».
- La page promet une suppression après 3 ans (047), une réponse sous 30 jours (046) et des sauvegardes gardées 30 jours (049) : ces engagements doivent être tenus, à la main si besoin.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
