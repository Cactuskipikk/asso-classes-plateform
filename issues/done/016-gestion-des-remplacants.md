# 016 - Gérer les remplacements de bout en bout

**Priorité :** P1 - Haute  
**Taille :** L

## Dépendances

**Dépend de :**
- **002** : Limiter chaque rôle aux données qui le concernent
- **012** : Réparer « Mes cours » pour les professeurs et les élèves

**Débloque :**
- **032** : Notifier les événements importants
- **039** : Compléter le rapport PowerPoint
- **040** : Fiabiliser l'export Excel et la page Rapports

## Consigne d'origine

§4.4 : « En cas d'indisponibilité du titulaire, l'admin peut affecter un remplaçant de manière ponctuelle ». « Tous les professeurs ont les mêmes droits fonctionnels. »

## État actuel

- `substituteId` existe et l'API l'accepte, mais aucun écran ne permet l'affectation.
- Depuis 002, le remplaçant peut lire par l'API la séance et ses élèves, mais aucune liste ne lui montre le cours : il ne peut ouvrir l'écran de séance (013) qu'avec le lien direct. Son accès aux élèves reste ouvert après la séance : à limiter ici.
- Seuls le titulaire et le remplaçant affecté peuvent pointer, pas l'admin. Sans écran d'affectation, personne ne peut pointer si le titulaire est absent.
- Un professeur peut lui-même affecter un remplaçant, ce qui revient à l'admin.

## Spécification

- Depuis une séance à venir, l'admin choisit un remplaçant parmi les professeurs disponibles.
- Le remplaçant voit cette séance et ses élèves, et peut tout remplir comme le titulaire, pour cette séance seulement.
- Réserver l'affectation à l'admin côté API.
- Refuser un remplaçant déjà occupé sur le créneau.

## Critères d'acceptation

- Le remplaçant réalise tout le parcours §5.2.
- Il n'a pas accès aux autres séances du cours.
- Titulaire et remplaçant sont tous deux identifiés dans l'historique.

## Réalisation (21/12/2026)

- Dans « Cours », l'admin choisit l'un des 8 prochains jours du cours, puis un remplaçant. Les professeurs qui ont déjà un cours à cette heure-là sont grisés, et le serveur les refuse aussi. Le remplaçant peut être retiré.
- Le remplaçant voit « Mes remplacements » dans « Mes cours » et dans « Présences » le jour même. Il remplit la séance comme le titulaire : présences, progression, contenu, devoirs, clôture.
- Il garde l'accès à cette séance et à ses élèves jusqu'à 7 jours après, pour corriger. Il ne voit pas les autres séances du cours.
- L'affectation est réservée à l'admin : `PUT /api/courses/[id]/substitute`. Le formulaire de séance n'accepte plus de remplaçant.
- Titulaire et remplaçant sont affichés sur la séance et dans son historique.
- Pas encore de notification au remplaçant ni aux familles : voir 032.
- Tests : `tests/api/substitutions.test.ts`, `e2e/substitution.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
