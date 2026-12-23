# 026 - Gérer la réinscription annuelle

**Priorité :** P3 - Basse  
**Taille :** L

## Dépendances

**Dépend de :**
- **008** : Créer l'écran admin de validation des inscriptions
- **024** : Clôturer une année scolaire et remettre les compteurs à zéro

**Débloque :**
- Aucune

## Consigne d'origine

§4.1 : « en début d'année scolaire (septembre), les parents confirment la réinscription de leurs enfants ».

## État actuel

Rien n'existe.

## Spécification

- L'admin ouvre une campagne de réinscription pour la nouvelle année.
- Le parent confirme ou décline pour chaque enfant et vérifie ses informations.
- La demande suit le même circuit de validation et d'affectation qu'une inscription (008).
- L'admin suit les réponses : confirmées, déclinées, sans réponse.
- Sans réponse, l'élève n'est inscrit dans aucune classe mais son compte n'est pas supprimé.

## Critères d'acceptation

- Un parent réinscrit ses enfants sans recréer de compte.
- Un enfant non réinscrit n'apparaît ni dans les classes ni dans les impayés de l'année.

## Réalisation (22/12/2026)

- Campagne pour l'**année active** (en septembre, comme le brief) : l'admin l'ouvre depuis « Inscriptions » ; une demande `ReEnrollment` est créée pour chaque élève actif d'une famille validée, et chaque parent reçoit une notification (`REENROLLMENT_OPEN`). Relancer l'ouverture ajoute les enfants inscrits depuis, sans doublon.
- Parent (« Mes enfants ») : « Réinscrire » ou « Ne pas réinscrire » pour chaque enfant, lien « Vérifier ses informations » vers la fiche (043). Il peut changer d'avis tant que l'école n'a pas validé, et répondre en retard après la clôture.
- Même circuit que 008 : un enfant confirmé attend que l'admin choisisse sa classe (classe active de l'année) et valide ; la famille est notifiée (`REENROLLMENT_APPROVED`).
- Un enfant non réinscrit quitte sa classe de l'année immédiatement ; son compte est gardé. « Clore la campagne » fait de même pour les enfants sans réponse (statut `NO_ANSWER`), après confirmation.
- Suivi admin : compteurs par statut, liste des enfants à placer (avec parent et téléphone), toutes les réponses.
- Impayés du tableau de bord : seuls les élèves inscrits dans une classe de l'année active sont comptés (critère « n'apparaît pas dans les impayés »). Le calcul complet reste à revoir avec 022.
- Lien avec la clôture d'année (024) : clôturer avec « garder les élèves » les laisse dans leur classe en attendant les réponses ; sans cette option, tout le monde attend d'être placé.
- Modèle `ReEnrollment`, migration `20261222130000_re_enrollments`, logique dans `src/lib/re-enrollment.ts`.
- Tests : `tests/api/re-enrollment.test.ts` (5 cas), `e2e/re-enrollment.spec.ts` (ouverture, réponses du parent avec changement d'avis, placement par l'admin). 213 tests API, 25 tests de bout en bout.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
