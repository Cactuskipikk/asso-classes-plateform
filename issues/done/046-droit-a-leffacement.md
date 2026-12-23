# 046 - Traiter les demandes d'effacement

**Priorité :** P1 - Haute  
**Taille :** L

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **028** : Centraliser la création et l'envoi des notifications

**Débloque :**
- **047** : Supprimer les archives après 3 ans

## Consigne d'origine

§7.2 : « le parent peut demander la suppression du compte de ses enfants. La demande est traitée par l'admin sous 30 jours. Les données sont anonymisées dans les archives statistiques. »

## État actuel

« Supprimer » un élève le désactive seulement : nom, email et date de naissance restent en base. Le parent ne peut faire aucune demande.

## Spécification

- Demande depuis la fiche enfant, avec suivi de son état.
- Liste admin avec échéance à 30 jours et alerte avant dépassement.
- Anonymisation irréversible : identité, email, mot de passe, date de naissance, notes libres, notifications.
- Conserver uniquement les statistiques non nominatives.
- Expliquer le sort des sauvegardes et vérifier les obligations comptables avant de toucher aux paiements.

## Critères d'acceptation

- Après traitement, aucune recherche ne permet de retrouver l'enfant.
- Les totaux de fréquentation ne changent pas.
- L'action est confirmée et tracée sans conserver l'identité.

## Réalisation

- **Demande** (parent) : lien « Demander la suppression du compte de cet enfant » sous la fiche enfant, avec confirmation. Une seule demande en cours par enfant ; échéance à 30 jours ; état affiché ensuite sur la fiche. Les admins reçoivent une notification `ERASURE_REQUESTED`.
- **Suivi** (admin) : carte « Demandes d'effacement » en tête de la page Inscriptions, échéance la plus proche d'abord, en rouge à 7 jours ou moins et en retard une fois dépassée. Bandeau sur le tableau de bord admin.
- **Effacement** ([erasure.ts](../../implementation/src/lib/erasure.ts)), après une case « Je confirme » (l'API exige `confirm: true`), en une transaction :
  - compte : nom « Anonyme #xxxxxx », email inutilisable, mot de passe aléatoire inconnu, téléphone et date de naissance vidés, lien avec la famille coupé, consentement effacé, compte désactivé (`ERASED`), sessions fermées ;
  - notifications qui le nomment supprimées (les siennes, celles qui pointent vers sa fiche ou le citent dans leur clé, la demande elle-même, les messages de validation de la famille) ; compteurs anti-abus liés à son email supprimés ;
  - restent, sans nom : présences, classe par année, genre, pour les statistiques ;
  - les paiements, pièces comptables, gardent le nom de l'enfant et du parent payeur, figés au moment de l'effacement (`studentName`, `payerName`), ainsi que leurs notes (décision du 22/12/2026). L'admin les retrouve dans la liste des paiements et dans l'export Excel (colonne « Payer »).
  - Trace : la demande garde ses dates et l'admin qui l'a traitée ; le parent demandeur est détaché. Le parent reçoit `ERASURE_DONE`, sans nom.
- **Politique de confidentialité** : la procédure et le délai des sauvegardes (30 jours) sont expliqués dans « Vos droits ».
- **Paiements** : noms conservés, décision du 22/12/2026 (Q14 dans [QUESTIONS.md](../QUESTIONS.md)). La politique de confidentialité et le [registre](../../docs/registre-des-traitements.md) indiquent une conservation de 10 ans. L'export Excel lit désormais tous les paiements de l'année, y compris ceux des enfants effacés, qui en étaient exclus.
- Tests : [erasure.test.ts](../../implementation/tests/api/erasure.test.ts) (6 cas), e2e dans [parent.spec.ts](../../implementation/e2e/parent.spec.ts) (demande et affichage, sans effacer les données partagées).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
