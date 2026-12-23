# 032 - Notifier les événements importants

**Priorité :** P2 - Normale  
**Taille :** M  
**Questions liées :** Q5 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **007** : Mettre les inscriptions en attente et les enregistrer en une fois
- **008** : Créer l'écran admin de validation des inscriptions
- **016** : Gérer les remplacements de bout en bout
- **028** : Centraliser la création et l'envoi des notifications

**Débloque :**
- Aucune

## Consigne d'origine

§4.9 : « annulation de cours, remplacement de professeur, nouvelles décisions, etc. » §5.1 : notification de nouvelle inscription et confirmation.

## État actuel

Aucune de ces notifications n'est créée. Annuler une séance n'informe personne (confirmé).

Depuis 016, l'admin affecte un remplaçant, mais personne n'en est prévenu.

Depuis 008, l'admin voit un compteur d'inscriptions en attente, mais ne reçoit pas de notification. La famille ne connaît la décision qu'en essayant de se connecter.

## Spécification

| Événement | Destinataires |
|---|---|
| Nouvelle inscription | Admins |
| Inscription validée ou refusée | Parent, et élève si validée |
| Séance annulée | Élèves concernés, leurs parents, professeur |
| Remplacement | Remplaçant, titulaire, élèves concernés, leurs parents |
| Nouvelle décision du bureau | Admins |

## Critères d'acceptation

- Chaque événement crée exactement une notification par destinataire concerné.
- Les autres familles ne reçoivent rien.

## Remarques

Les décisions vont aux admins, seuls à avoir accès aux réunions. À étendre au bureau selon Q5.

## Réalisation (21/12/2026)

| Événement | Destinataires |
|---|---|
| Nouvelle inscription, ou enfant ajouté par un parent | Admins actifs |
| Inscription validée | Parent et enfants validés |
| Inscription refusée | Parent, avec le motif |
| Séance annulée | Élèves actifs de la classe, leurs parents, titulaire, remplaçant |
| Remplaçant affecté ou changé | Nouveau remplaçant, ancien remplaçant, titulaire, élèves et parents |
| Nouvelle décision du bureau | Les autres admins |

- Remettre le même remplaçant ou modifier le contenu d'une séance ne prévient personne.
- Une famille refusée ne peut pas se connecter : elle ne verra le refus qu'avec l'envoi d'emails (029).
- Cours collectifs : seuls les élèves de la classe sont prévenus, en attendant 018.
- Tests : `tests/api/notifications.test.ts`, et parcours d'inscription dans `e2e/registration.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
