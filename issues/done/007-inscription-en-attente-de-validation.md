# 007 - Mettre les inscriptions en attente et les enregistrer en une fois

**Priorité :** P0 - Critique  
**Taille :** L  
**Questions liées :** Q9 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test

**Débloque :**
- **008** : Créer l'écran admin de validation des inscriptions
- **032** : Notifier les événements importants
- **043** : Permettre au parent de gérer les informations de ses enfants

## Consigne d'origine

§5.1 : « L'inscription est soumise. L'admin reçoit une notification. L'admin valide l'inscription et affecte chaque élève à une classe. Le parent et l'élève reçoivent une confirmation et peuvent se connecter. »

## État actuel

- Le compte parent est créé, connecté, puis chaque enfant est ajouté par un appel séparé. Si un enfant échoue, le parent reste créé et une nouvelle tentative répond « email déjà utilisé ».
- Les comptes sont actifs immédiatement.
- `POST /api/students` accepte un `classId` envoyé par un parent (confirmé).

## Spécification

- Un seul appel pour le parent et ses enfants, dans une transaction : tout est créé ou rien.
- Ajouter un état d'inscription : en attente, validée, refusée. La connexion est impossible tant qu'elle n'est pas validée, avec un message explicite.
- Ignorer ou refuser `classId` lorsqu'il vient d'un parent.
- Contrôler les emails en double, y compris entre enfants du même formulaire.
- Enregistrer le consentement au nom du parent, avec sa date et la version de la politique acceptée.

## Critères d'acceptation

- Un enfant invalide n'entraîne aucune création.
- Un compte en attente ne peut pas se connecter.
- Après envoi, le parent voit une page « inscription en attente ».
- Les comptes existants restent utilisables après la migration.

## Remarques

Q9 (enfants sans adresse email) peut modifier le formulaire.

## Réalisation (21/12/2026)

- Le formulaire envoie le parent et ses enfants (1 à 10) en un seul appel : tout est créé ou rien.
- Comptes en attente, connexion refusée avec un message clair. Une famille refusée peut refaire une demande.
- Un enfant ajouté plus tard par son parent passe aussi par la validation, et la classe envoyée par un parent est ignorée.
- Consentement daté, avec la version de la politique. Cette version est un brouillon jusqu'à 045.
- Les comptes existants sont marqués validés par la migration `registrations_and_rate_limits`.
- Q9 reste ouverte : email obligatoire et unique pour chaque enfant.
- Tests : `tests/api/registrations.test.ts` et `e2e/registration.spec.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
