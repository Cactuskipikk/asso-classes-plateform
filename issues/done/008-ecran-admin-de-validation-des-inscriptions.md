# 008 - Créer l'écran admin de validation des inscriptions

**Priorité :** P1 - Haute  
**Taille :** M

## Dépendances

**Dépend de :**
- **007** : Mettre les inscriptions en attente et les enregistrer en une fois

**Débloque :**
- **026** : Gérer la réinscription annuelle
- **032** : Notifier les événements importants
- **054** : Recentrer le tableau de bord admin sur la journée

## Consigne d'origine

§5.3 : l'admin « vérifie les inscriptions en attente et les valide ». §4.1 : « l'admin affecte chaque élève inscrit à une classe ».

## État actuel

Aucun écran ni compteur. L'affectation à une classe existe seulement dans la fiche élève.

## Spécification

- Lister les demandes en attente, regroupées par famille, avec coordonnées et enfants.
- Valider en choisissant une classe pour chaque enfant, ou refuser avec un motif.
- Afficher le nombre de demandes en attente sur le tableau de bord et dans le menu.
- Pour une classe par tranche d'âge, signaler sans bloquer un enfant hors de la tranche.

## Critères d'acceptation

- Après validation, parent et enfants peuvent se connecter et chaque enfant a une classe.
- Une demande déjà traitée ne peut pas l'être une seconde fois.

## Réalisation (21/12/2026)

- Réalisée avec 007, sans quoi aucune famille inscrite n'aurait pu être acceptée.
- Page « Inscriptions » par famille : une classe par enfant, alerte non bloquante sur l'âge, refus avec motif.
- Nombre de demandes affiché dans le menu et sur le tableau de bord.
- Une demande déjà traitée ne peut pas l'être deux fois, même par deux admins en même temps.
- La famille n'est pas prévenue par email : voir 029 et 032.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
