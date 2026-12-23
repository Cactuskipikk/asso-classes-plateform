# Mise en ligne

Ce guide rassemble ce qu'il faut décider et faire pour ouvrir l'application aux familles. L'application est un site Next.js avec une base PostgreSQL : elle fonctionne chez n'importe quel hébergeur qui propose les deux.

## 1. Choisir l'hébergeur

### Contraintes à respecter

L'application contient des données d'enfants. L'inscription à un cours religieux peut aussi révéler une conviction, qui est une donnée sensible au sens du RGPD. L'hébergeur doit donc :

- stocker les données (base et sauvegardes) dans l'Union européenne ;
- signer un contrat de sous-traitance RGPD (souvent appelé « DPA ») avec l'association ;
- chiffrer les données stockées et les sauvegardes, et accepter les connexions chiffrées (TLS) vers la base ;
- faire une sauvegarde par jour, la garder 30 jours, et permettre une restauration complète en moins de 4 heures ;
- permettre de lancer des tâches à heure fixe : rappels de cours, alertes après des absences, suppression des données après 3 ans.

La politique de confidentialité promet déjà ces durées : sauvegardes gardées 30 jours, données supprimées 3 ans après l'année scolaire, paiements gardés 10 ans.

### Les options

| Option | Exemples | Pour | Contre |
|---|---|---|---|
| Plateforme française ou européenne avec base gérée | Scalingo, Clever Cloud | Données en France, sauvegardes et chiffrement inclus, presque rien à administrer | Payant, avec un budget modeste |
| Vercel et une base gérée dans une région de l'UE | Vercel + Neon ou Supabase | Gratuit pour démarrer, déjà prévu dans `.env.example` | Sociétés américaines ; sauvegardes limitées dans les offres gratuites |
| Serveur loué | OVH, Scaleway, Hetzner | Le moins cher | Sauvegardes, mises à jour et sécurité à gérer soi-même ; à éviter sans bénévole technique |

**Recommandation :** une plateforme européenne avec base gérée. C'est le meilleur compromis pour des données d'enfants, avec le moins de travail pour l'association.

### Une fois l'hébergeur choisi

Ces sujets en dépendent et sont suivis dans les issues :

- **048, chiffrement au repos** : vérifier ce que l'hébergeur chiffre, l'écrire, et imposer `sslmode=require` dans `DATABASE_URL`.
- **049, sauvegardes et restauration** : activer les sauvegardes automatiques, ajouter une copie dans une autre région de l'UE si l'offre ne le fait pas, écrire la procédure de restauration et la tester une fois sur une base séparée.
- **Tâches quotidiennes** : les brancher sur le planificateur de l'hébergeur, voir la section 4 bis.
- Indiquer l'hébergeur dans `config/association.json` (champ `host`) et dans le [registre des traitements](../docs/registre-des-traitements.md).

## 2. Renseigner l'association

Remplir [config/association.json](config/association.json). Ces informations s'affichent sur la page « Politique de confidentialité ». Tant qu'un champ est vide, la page indique « Version provisoire ».

| Champ | Contenu |
|---|---|
| `name` | Nom officiel de l'association |
| `address` | Adresse du siège |
| `representative` | Responsable des données, en général le président ou la présidente |
| `contact` | Email pour les demandes sur les données personnelles |
| `host` | Hébergeur : raison sociale, adresse, pays où sont stockées les données |

Le fichier est lu à la compilation : il faut reconstruire l'application après l'avoir modifié.

Avant l'ouverture, faire relire la politique de confidentialité et ses traductions par l'association. Compléter aussi le [registre des traitements](../docs/registre-des-traitements.md), qui reste hors de l'application.

## 3. Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Adresse de la base PostgreSQL de production, avec `sslmode=require` |
| `AUTH_SECRET` | Secret des sessions, à générer avec `openssl rand -base64 32` et à ne jamais réutiliser ailleurs |
| `NEXTAUTH_URL` | Adresse publique du site, par exemple `https://cours.mon-asso.fr` |
| `NEXT_PUBLIC_CENTER_TIMEZONE` | Fuseau horaire du centre, `Europe/Paris` par défaut. Il sert aux horaires et aux retards ; il est lu à la compilation |
| `CRON_SECRET` | Secret des tâches quotidiennes, au moins 16 caractères, à générer avec `openssl rand -hex 32`. Sans lui, la route des tâches est désactivée |
| `EMAIL_PROVIDER` | `brevo` pour envoyer les emails. Absent ou `test` : aucun email ne part (mode test) |
| `BREVO_API_KEY` | Clé d'API Brevo (section 4 ter), à garder secrète |
| `EMAIL_FROM` | Adresse d'expédition, sur le domaine de l'association, par exemple `ne-pas-repondre@mon-asso.fr` |
| `EMAIL_FROM_NAME` | Nom d'expéditeur affiché, « École Mustafa » par défaut |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Clés des notifications push (section 4 quater). Sans elles, le push est désactivé et n'apparaît pas dans Paramètres. La clé privée reste secrète |
| `VAPID_SUBJECT` | Contact donné aux services push, par exemple `mailto:contact@mon-asso.fr`. Par défaut : `NEXTAUTH_URL` |

Ne jamais définir `TEST_DATABASE_URL` en production : les tests effacent cette base.

## 4. Déployer

`npm run build` compile l'application et ne touche jamais à la base de données.

1. Sauvegarder la base.
2. Appliquer les migrations : `npm run db:deploy`.
3. Au premier déploiement seulement, créer l'administrateur avec `npm run db:create-admin`, après avoir défini `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME` et `ADMIN_LAST_NAME`.
4. Créer les séances de l'année des cours existants : `npm run db:plan-sessions`. On peut le relancer sans risque ; les nouveaux cours sont planifiés automatiquement.
5. Si un proxy (Nginx, Caddy…) précède l'application, y limiter la taille des requêtes à 256 Ko, par exemple avec `client_max_body_size 256k;`. L'application refuse déjà au-delà, mais seulement quand la taille est annoncée.

Ne jamais lancer `npm run db:seed` ni `npm run db:setup` en production. Ils créent des comptes de démonstration aux mots de passe publics ; le script refuse de toute façon une base qui n'est pas locale.

**Base créée avant l'arrivée des migrations** (avec `prisma db push`) : après sauvegarde, exécuter une seule fois `npx prisma migrate resolve --applied 20261221000000_init`, puis `npm run db:deploy`.

## 4 bis. Lancer les tâches quotidiennes

Certaines actions doivent se faire seules chaque jour : nettoyage des blocages de connexion, rappels des demandes d'effacement, rappels de revue des décisions du bureau (037), rappels de cours la veille ou l'avant-veille (033), anonymisation des archives 3 ans après la clôture d'une année, l'administration étant prévenue 30 jours avant (047), alerte des élèves en retard de 2 mois de cotisation, un seul message par jour (034), nouvel essai des emails en échec (029). Il faut les lancer **une fois par jour**, de préférence tôt le matin (par exemple à 6 h). Un rappel de cours n'est jamais envoyé en retard : un jour manqué n'en rattrape pas.

Deux façons, selon l'hébergeur :

- **Appeler une adresse** (plateformes avec planificateur, Vercel Cron, ou un service externe) : `GET` ou `POST` sur `https://<site>/api/cron/daily` avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. Par exemple :

  ```bash
  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://cours.mon-asso.fr/api/cron/daily
  ```

- **Lancer une commande** (serveur loué, ou plateforme qui exécute des commandes planifiées) : `npm run jobs:daily`, avec les mêmes variables d'environnement que le site. Exemple de ligne crontab :

  ```
  0 6 * * * cd /srv/app && npm run jobs:daily >> /var/log/asso-jobs.log 2>&1
  ```

Lancer deux fois le même jour ne refait rien. Un jour manqué est rattrapé au lancement suivant, dans la limite de 7 jours. Si une tâche échoue, les autres tournent quand même, la route répond 500 (le planificateur peut alors alerter) et l'erreur est gardée. Dans **Paramètres**, la carte « Tâches automatiques » montre la dernière réussite de chaque tâche, et un avertissement si rien n'a tourné depuis 2 jours.

## 4 ter. Envoyer les emails avec Brevo

Les notifications partent aussi par email à ceux qui l'ont choisi (Paramètres > Notifications), juste après leur création. Sans configuration, l'application reste en mode test : rien ne part.

1. Créer un compte Brevo au nom de l'association.
2. Dans Brevo, ajouter le domaine de l'association (rubrique des expéditeurs et domaines) et créer chez le gestionnaire du domaine les enregistrements DNS que Brevo affiche : code de vérification et DKIM. Ajouter aussi un enregistrement DMARC si le domaine n'en a pas, par exemple `_dmarc` en TXT : `v=DMARC1; p=none; rua=mailto:contact@mon-asso.fr`. Attendre que Brevo marque le domaine comme authentifié.
3. Créer une clé d'API Brevo (rubrique SMTP et API) et la mettre dans `BREVO_API_KEY`, avec `EMAIL_PROVIDER=brevo` et `EMAIL_FROM`.
4. Dans **Paramètres > Emails**, cliquer « M'envoyer un email de test » et vérifier qu'il arrive dans la boîte de réception, pas dans les indésirables.

Si Brevo est en panne ou refuse un envoi, l'erreur est gardée et l'email réessayé : au prochain envoi après 10 minutes, et chaque jour par la tâche « Relance des emails en échec ». Après 5 échecs, l'email est abandonné (la notification reste dans l'application). Un email de plus de 2 jours n'est plus envoyé. La carte « Emails » montre les envois des 7 derniers jours et la dernière erreur.

Les emails ne contiennent le détail que des informations pratiques (cours annulé, rappel de cours, remplaçant, inscription). Pour le reste (absences, impayés, effacement, décisions), ils donnent le titre et renvoient vers l'application.

## 4 quater. Envoyer les notifications push

Une fois le site installé sur l'écran d'accueil (iPhone et Android) ou ouvert dans un navigateur d'ordinateur, chacun peut recevoir les notifications même application fermée. Cela passe par Web Push, sans service payant : Apple, Google ou Mozilla acheminent les messages.

1. Générer les clés une seule fois, sur n'importe quel ordinateur : `npx web-push generate-vapid-keys`.
2. Mettre la clé publique dans `VAPID_PUBLIC_KEY` et la clé privée dans `VAPID_PRIVATE_KEY`, plus `VAPID_SUBJECT`. Ne jamais changer les clés ensuite : tous les appareils devraient être réactivés.
3. Le site doit être en HTTPS. Sur iPhone, il faut iOS 16.4 ou plus récent, et l'application doit être installée sur l'écran d'accueil.
4. Dans **Paramètres > Notifications**, cliquer « Activer sur cet appareil », accepter la demande du téléphone, puis « Envoyer un essai ». Le faire sur un iPhone et sur un Android, application fermée.

Chaque personne active le push appareil par appareil. L'interrupteur « Notifications push » l'arrête partout. Un appareil que le service push déclare disparu est retiré, de même après 5 échecs de suite. Un push n'est pas renvoyé en cas d'échec : la notification reste dans l'application, et part par email si la personne l'a choisi.

L'écran verrouillé ne montre le texte que des informations pratiques (cours annulé, rappel de cours, remplaçant, inscription acceptée). Pour le reste, il affiche « Nouveau message de l'école ».

## 5. Avant d'ouvrir aux familles

- [ ] Hébergeur choisi, contrat RGPD signé, données dans l'UE.
- [ ] Sauvegardes automatiques actives et une restauration testée (049).
- [ ] Chiffrement vérifié et documenté (048).
- [ ] `config/association.json` rempli, politique de confidentialité relue.
- [ ] Registre des traitements complété.
- [ ] Administrateur créé, comptes de démonstration absents.
- [ ] Année scolaire créée dans Paramètres, ainsi que les fermetures (vacances, jours fériés).
- [ ] `CRON_SECRET` défini et tâches quotidiennes planifiées (section 4 bis) ; la carte « Tâches automatiques » montre une réussite.
- [ ] Emails configurés avec Brevo (section 4 ter) ; l'email de test arrive hors des indésirables.
- [ ] Clés push définies (section 4 quater) ; l'essai arrive sur un iPhone et un Android, application fermée.
- [ ] Cotisation de l'année réglée dans **Paiements** (rythme, montant, mois dus) et tarifs réduits ou gratuits saisis élève par élève : sans montant, aucun impayé n'est calculé (022).
- [ ] Engagements tenus : réponse aux demandes d'effacement sous 30 jours (les rappels arrivent à 7 jours de l'échéance), anonymisation des données 3 ans après la clôture (047, automatique), sauvegardes gardées 30 jours.
