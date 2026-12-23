# 029 - Envoyer les notifications par email

**Priorité :** P1 - Haute  
**Taille :** M  
**Questions liées :** Q3 ([QUESTIONS.md](../QUESTIONS.md))

## Dépendances

**Dépend de :**
- **028** : Centraliser la création et l'envoi des notifications

**Débloque :**
- **053** : Permettre de réinitialiser un mot de passe oublié

## Consigne d'origine

§4.9 et §10 : « Notifications V1 : push + email uniquement. »

## État actuel

Aucun service ni bibliothèque d'envoi.

## Spécification

- Brancher le fournisseur choisi derrière le service 028, avec un mode de test qui n'envoie rien.
- Modèles sobres dans les 5 langues, y compris de droite à gauche, avec version texte.
- Limiter les données personnelles dans les emails ; renvoyer vers l'application pour le détail.
- Configurer le domaine d'expédition (SPF, DKIM, DMARC).

## Critères d'acceptation

- Un email de test arrive dans une vraie boîte, hors indésirables.
- Une panne du fournisseur est enregistrée puis réessayée.

## Remarques

**Bloquée par Q3** (fournisseur et domaine d'expédition).

## Débloquée (22/12/2026)

Réponse à Q3 (Brevo ; domaine et adresse d'expédition encore à fournir, le code peut avancer avec un mode test) dans [QUESTIONS.md](../QUESTIONS.md).

## Réalisation (22/12/2026)

- Fournisseur Brevo (Q3) par son API HTTP, sans bibliothèque (`src/lib/email/transport.ts`). Mode test par défaut (`EMAIL_PROVIDER` absent ou `test`) : rien ne part, les messages restent en mémoire pour les tests.
- Envoi juste après la création de la notification (`notify()`), puis relance : au prochain envoi après 10 minutes, et chaque jour par la tâche `email-retries`. Chaque email est réservé avant l'envoi (pas de double envoi). Erreur et nombre d'essais gardés (`Notification.emailAttempts`, `emailTriedAt`, `emailSentAt`, `emailError` ; migration `20261222180000_emails`). Abandon après 5 essais (`FAILED`), pas d'envoi après 2 jours (`SKIPPED`), ni aux personnes effacées ou qui ont coupé les emails.
- Modèle sobre dans la langue du destinataire, de droite à gauche en arabe et sorani, avec version texte et lien vers l'écran concerné (`src/lib/email/templates.ts`). Le détail n'est donné que pour les notifications pratiques (cours annulé, rappel, remplaçant, inscription, réinscription, 70 cours) ; sinon le titre et « Ouvrez l'application pour voir le détail ».
- Carte « Emails » dans Paramètres (admin) : mode, envois des 7 derniers jours, dernière erreur, bouton « M'envoyer un email de test » (`/api/email`, `/api/email/test`).
- DEPLOYMENT.md : variables, compte Brevo, DNS (vérification, DKIM, DMARC), email de test ; `.env.example` complété.
- Tests : `tests/api/emails.test.ts` (langue, données limitées, panne simulée puis nouvel essai, abandon, carte), `tests/api/jobs.test.ts`, `e2e/settings.spec.ts`.

Reste, hors du code : créer le compte Brevo, configurer le domaine et vérifier qu'un email de test arrive hors des indésirables (liste de contrôle de DEPLOYMENT.md). Il faut pour cela le nom de domaine et l'adresse d'expédition de l'association.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
