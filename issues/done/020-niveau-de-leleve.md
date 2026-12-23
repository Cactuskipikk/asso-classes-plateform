# 020 - Définir et afficher le niveau de l'élève

**Priorité :** P2 - Normale  
**Taille :** M  
**Questions liées :** Q6 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **013** : Permettre au professeur de remplir et clôturer une séance

**Débloque :**
- Aucune

## Consigne d'origine

§4.3 : « le professeur note le contenu abordé et le niveau de l'élève ». §4.11 : « Niveau actuel de l'enfant ».

## État actuel

Seuls les éléments appris par cœur ont un niveau. Il n'existe pas de niveau général de l'élève.

## Spécification

À préciser après Q6. Proposition :
- Une appréciation générale par élève, avec les trois niveaux existants et un commentaire court.
- Elle est mise à jour par le professeur pendant la séance et son historique est conservé.
- Le parent et l'élève voient la dernière appréciation et sa date.

## Critères d'acceptation

- Le professeur met le niveau à jour depuis l'écran de séance.
- Le parent voit le niveau actuel de chaque enfant.

## Remarques

**Bloquée par Q6** : le brief ne dit pas ce qu'est ce « niveau ».

## Débloquée (22/12/2026)

Réponse à Q6 dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

Réponse à Q6 : une appréciation générale (Acquis / En cours / En apprentissage) avec un court commentaire, historique gardé.

- Nouveau modèle `StudentAppraisal` : niveau, commentaire (500 caractères au plus), auteur, année, date. On ne modifie jamais une appréciation : la suivante s'ajoute, ce qui garde l'historique. Migration `20261222210000_student_appraisals`.
- Écran de séance : le bouton « Progression » de chaque élève ouvre d'abord l'appréciation générale. On y voit la dernière (niveau, date, auteur, commentaire), on choisit un niveau, on ajoute un commentaire si on veut, puis « Enregistrer l'appréciation ». Les précédentes sont repliées en dessous.
- Parent et élève : « Niveau actuel » en tête du suivi de chaque enfant, sur l'accueil et sur la fiche de l'enfant. Seule la dernière appréciation, avec sa date, est montrée. L'API ne renvoie l'historique qu'aux professeurs et à l'admin.
- Droits : seul un professeur de l'élève, ou l'admin, peut ajouter une appréciation. Le parent et l'élève ne voient que la leur.
- Données personnelles : les appréciations sont effacées avec les données de l'enfant (effacement, 046) et à l'anonymisation de leur année (047). La simulation de rétention les compte.
- Route : `GET`/`POST /api/students/[id]/appraisals`. Le suivi (`/api/students/[id]/follow-up`) renvoie aussi la dernière. Textes `appraisal.*` en 5 langues.
- Seed : une appréciation pour le premier élève.
- Tests : `tests/api/appraisals.test.ts` (saisie, droits, niveau inconnu, commentaire trop long, historique, dernière seule pour la famille, effacement), `tests/api/retention.test.ts` complété, `e2e/attendance.spec.ts` étendu (le professeur saisit, le parent voit).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
