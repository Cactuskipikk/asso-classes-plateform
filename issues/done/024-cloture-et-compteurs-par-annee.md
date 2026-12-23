# 024 - Clôturer une année scolaire et remettre les compteurs à zéro

**Priorité :** P1 - Haute  
**Taille :** L

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- **025** : Réserver l'historique des années passées à l'admin
- **026** : Gérer la réinscription annuelle
- **027** : Finaliser le compteur et la récompense des 70 cours
- **040** : Fiabiliser l'export Excel et la page Rapports
- **047** : Supprimer les archives après 3 ans

## Consigne d'origine

§4.13 : à la clôture, « les données sont archivées » et « les compteurs de cours sont remis à zéro ». §4.7 : le compteur est annuel.

## État actuel

- « Archiver » change seulement l'indicateur `active`.
- Le compteur additionne toutes les présences depuis toujours : inchangé après création d'une nouvelle année (confirmé).
- L'ancien planning reste actif et les élèves gardent leur ancienne classe.

## Spécification

- Archiver signifie : lecture seule et rattaché à son année. Ne rien supprimer ni déplacer.
- Filtrer compteurs, progression, planning, tableaux de bord et statistiques sur l'année active.
- Conserver la classe de l'élève pour chaque année, au lieu du seul `classId` actuel.
- Assistant de clôture : résumé, confirmation, puis exécution dans une transaction. Garantir une seule année active.
- Permettre de reprendre les classes et le planning de l'année précédente comme point de départ.

## Critères d'acceptation

- Nouvelle année : compteurs à 0, anciens cours absents du planning.
- Les données de l'année close sont intactes et non modifiables.

## Réalisation

- **Préparer puis clôturer** : la première année s'ouvre à sa création ; les suivantes sont créées « en préparation ». Seule la clôture change l'année active, il n'y en a donc toujours qu'une. Le bouton « Archiver » a disparu.
- **Assistant** ([close-year-dialog.tsx](../../implementation/src/components/dashboard/close-year-dialog.tsx)) : résumé (classes, cours, élèves, séances, présences, paiements conservés ; séances vides à venir retirées), choix de l'année suivante, deux options : reprendre classes et planning (coché par défaut) et garder chaque élève dans sa classe (décoché par défaut : les élèves sont à replacer).
- **Clôture** ([school-year.ts](../../implementation/src/lib/school-year.ts), une transaction) : la classe de chaque élève est gardée pour l'année close (nouvelle table `StudentYear`), classes et cours actifs copiés si demandé, ancien planning désactivé, séances vides à venir retirées, année marquée `closedAt`. Les séances de la nouvelle année sont ensuite planifiées (017). Rien d'autre n'est supprimé ni déplacé.
- **Lecture seule** : toute modification d'une année close renvoie 409 `year_closed`, avec un message traduit (présences, séance, badge, cours, classes, progression, paiements, réunions, décisions, rattachement d'un élève à une ancienne classe, l'année elle-même).
- **Compteurs annuels** : compteur des 70 cours, taux de présence (parent, élève), progression et historique de présences de la fiche élève ne comptent que l'année active.
- Tests : [school-year.test.ts](../../implementation/tests/api/school-year.test.ts) (8 cas), e2e « Fermetures » et assistant dans [settings.spec.ts](../../implementation/e2e/settings.spec.ts).

## Reste pour d'autres issues

- Consultation des années passées par l'admin (sélecteur, bandeau « année archivée ») : 025.
- Rapports et exports par année : 025 et 040.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
