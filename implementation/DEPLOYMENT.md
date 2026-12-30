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

**Pour démarrer sans budget :** Vercel et Neon, avec des sauvegardes chiffrées faites par GitHub. Le protocole complet est en [section 6](#6-protocole--mise-en-ligne-gratuite-avec-vercel-et-neon).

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
| `DEMO_MODE` | `true` seulement sur un site de démonstration (section 6.10) : la page de connexion affiche les comptes de démonstration et aucun email ne part. **Jamais sur le site de l'association** |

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

- **Appeler une adresse** (plateformes avec planificateur, Vercel Schedules, ou un service externe) : `GET` ou `POST` sur `https://<site>/api/cron/daily` avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. Par exemple :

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

- [ ] Hébergeur choisi, contrat RGPD signé, données dans l'UE (avec Vercel et Neon : section 6).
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

## 6. Protocole : mise en ligne gratuite avec Vercel et Neon

Ce protocole met l'application en ligne sans frais :

| Rôle | Service | Où sont les données |
|---|---|---|
| Site et API | Vercel, offre gratuite « Hobby » | Fonctions exécutées à Francfort (`fra1`, fixé dans [vercel.json](vercel.json)) |
| Base PostgreSQL | Neon, offre gratuite | AWS Francfort (`eu-central-1`) |
| Tâches quotidiennes | Vercel Schedules (en bêta, remplace les Cron Jobs), déclaré dans `vercel.json` | — |
| Sauvegardes | GitHub Actions ([backup.yml](../.github/workflows/backup.yml)) vers un stockage objet européen, par exemple Scaleway à Paris | Paris, chiffrées |
| Emails et push | Brevo (section 4 ter) et Web Push (section 4 quater) | — |

Les conditions des offres gratuites changent souvent : vérifier les quotas au moment de l'inscription.

### 6.1 Limites à connaître

- Une variable réglée sur « Production, Preview, and Development » (c'est le cas de celles créées par l'intégration Neon) est aussi donnée aux prévisualisations : la réserver à Production pour le site de l'association.
- Vercel et Neon sont des sociétés américaines. Les données restent stockées dans l'UE, mais il faut accepter leur contrat de sous-traitance (DPA) et les inscrire au [registre des traitements](../docs/registre-des-traitements.md).
- L'offre « Hobby » de Vercel est réservée à un usage non commercial, et un seul compte peut l'administrer. Le compte doit donc appartenir à l'association, et ses identifiants être partagés par le gestionnaire de mots de passe (6.3).
- Neon gratuit ne garde l'historique que quelques heures. La sauvegarde quotidienne de la section 6.7 est **obligatoire** pour tenir la promesse de la politique de confidentialité (une sauvegarde par jour, gardée 30 jours).
- La base Neon se met en veille après quelques minutes sans requête. La première page après une pause prend une seconde de plus.
- Une réponse de Vercel ne peut dépasser 4,5 Mo. Les exports d'une association de cette taille restent bien en dessous.

### 6.2 Comptes à créer

Tous au nom de l'association, avec une adresse email de l'association (pas une adresse personnelle) et la **double authentification activée** :

1. **GitHub** : le dépôt du code, privé de préférence. Dans un dépôt public, GitHub arrête les tâches planifiées après 60 jours sans activité, et les sauvegardes s'arrêteraient.
2. **Vercel** : se connecter avec le compte GitHub.
3. **Neon**.
4. **Brevo** (section 4 ter).
5. **Scaleway**, ou un autre stockage objet compatible S3 situé dans l'UE, pour les sauvegardes.
6. **Un gestionnaire de mots de passe partagé**, par exemple Bitwarden (une organisation gratuite accepte deux personnes). Deux membres du bureau y ont accès, pas plus.

### 6.3 Les secrets

**Règles :**

- Un secret n'est jamais écrit dans le code, dans un ticket, dans un email ou dans un chat, y compris avec une IA.
- Chaque secret a son original dans le gestionnaire de mots de passe. Vercel et GitHub n'en ont qu'une copie.
- Dans Vercel, chaque variable est réservée à l'environnement **Production** et cochée **Sensitive** : elle ne peut alors plus être relue, seulement remplacée.
- Après tout changement de variable dans Vercel, il faut **redéployer** (Deployments > ⋯ > Redeploy) : une variable n'est lue qu'au déploiement.
- Aucun secret ne reste sur un ordinateur. Pour une commande ponctuelle (migrations, création de l'administrateur), on le tape au clavier dans le terminal, sans l'écrire dans un fichier (6.5).

**Où vit chaque secret :**

| Secret | Créé avec | Copie dans | Si on le change |
|---|---|---|---|
| Adresse « pooled » de Neon | Neon > Connect, option « Connection pooling » activée | Vercel : `DATABASE_URL` | Remplacer dans Vercel, redéployer |
| Adresse directe de Neon | Neon > Connect, option « Connection pooling » désactivée | GitHub : secret `BACKUP_DATABASE_URL` | Remplacer dans GitHub |
| `AUTH_SECRET` | `openssl rand -base64 32` | Vercel | Tout le monde est déconnecté et doit se reconnecter |
| `CRON_SECRET` | `openssl rand -hex 32` | Vercel (Vercel Schedules le lit lui-même) | Remplacer dans Vercel, redéployer |
| `BREVO_API_KEY` | Brevo > SMTP et API | Vercel | Créer la nouvelle clé, la mettre dans Vercel, redéployer, puis supprimer l'ancienne dans Brevo |
| `VAPID_PRIVATE_KEY` (et la clé publique) | `npx web-push generate-vapid-keys` | Vercel | À éviter : chaque appareil devra réactiver le push. Seulement en cas de fuite |
| Clés d'accès du stockage objet | Scaleway > IAM, clé limitée au stockage objet | GitHub : secrets `BACKUP_S3_ACCESS_KEY` et `BACKUP_S3_SECRET_KEY` | Remplacer dans GitHub, supprimer l'ancienne clé |
| Clé privée de sauvegarde `age` | `age-keygen` (6.7) | **Nulle part ailleurs** que le gestionnaire de mots de passe, avec une copie imprimée rangée au local de l'association | Les anciennes sauvegardes ne peuvent être lues qu'avec l'ancienne clé : la garder 30 jours de plus |
| Mot de passe du premier administrateur | Choisi à la création (6.5) | Nulle part : seulement dans la tête de la personne | Depuis le site, Paramètres > Mot de passe |

Les adresses Neon contiennent le mot de passe de la base. Pour le changer : Neon > Roles > Reset password, puis remplacer `DATABASE_URL` dans Vercel (et redéployer) et `BACKUP_DATABASE_URL` dans GitHub.

**En cas de fuite d'un secret** (ordinateur perdu, membre du bureau qui part, secret collé par erreur quelque part), on change dans l'ordre : le mot de passe de la base, `AUTH_SECRET`, `CRON_SECRET`, la clé Brevo et les clés du stockage objet. On redéploie, puis on vérifie l'accès aux comptes et la double authentification.

**Variables non secrètes**, mais à définir aussi dans Vercel (Production) : `NEXTAUTH_URL`, `NEXT_PUBLIC_CENTER_TIMEZONE`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (rôle de chacune : section 3).

### 6.4 Créer la base sur Neon

1. Neon > New project. Région : **AWS Europe Central 1 (Frankfurt)**. Version de PostgreSQL : celle proposée par défaut, à noter.
2. Dans Connect, copier les deux adresses dans le gestionnaire de mots de passe :
   - l'adresse **pooled** (le nom d'hôte contient `-pooler`), pour le site ; y ajouter à la fin `&pgbouncer=true&connect_timeout=15` ;
   - l'adresse **directe** (sans `-pooler`), pour les migrations et les sauvegardes.
   Les deux doivent contenir `sslmode=require`.
3. Accepter le DPA de Neon et noter dans le registre des traitements ce qu'il dit du chiffrement des données stockées (issue 048).

### 6.5 Préparer la base depuis un ordinateur

Une seule fois, depuis le dossier `implementation/` d'une copie à jour du code, avec Node 24 :

```bash
npm ci

# Taper l'adresse DIRECTE de Neon, rien ne s'affiche à l'écran :
read -rs DATABASE_URL && export DATABASE_URL

npm run db:deploy        # crée les tables

export ADMIN_EMAIL="presidence@mon-asso.fr" ADMIN_FIRST_NAME="Prénom" ADMIN_LAST_NAME="Nom"
read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
npm run db:create-admin  # crée le premier administrateur

unset DATABASE_URL ADMIN_PASSWORD
```

Ne jamais lancer `npm run db:seed` ni `npm run db:setup` : ils créent des comptes de démonstration. `npm run db:plan-sessions` n'est pas utile sur une base neuve.

### 6.6 Créer le site sur Vercel

1. Vercel > Add New > Project, importer le dépôt GitHub.
2. **Root Directory** : `implementation`. Framework : Next.js (détecté). Ne pas changer les commandes de build.
3. Avant le premier déploiement, ajouter toutes les variables de la section 6.3, pour **Production** seulement et cochées **Sensitive** pour les secrets. Pour `NEXTAUTH_URL`, mettre l'adresse définitive du site (étape 6), ou provisoirement l'adresse stable `https://<projet>.vercel.app`. **Jamais l'adresse d'un déploiement** (`https://<projet>-xxxxxxx-<équipe>.vercel.app`) : elle reste figée sur ce déploiement, et la déconnexion comme les liens des emails y renverraient.
4. Settings > Build and Deployment > Node.js Version : **24.x** (la version des tests, aussi fixée par `engines` dans `package.json`).
5. Lancer le déploiement. Il dure quelques minutes.
6. **Nom de domaine** (recommandé) : Settings > Domains, ajouter par exemple `cours.mon-asso.fr` et créer chez le gestionnaire du domaine l'enregistrement DNS affiché par Vercel. Mettre ensuite cette adresse dans `NEXTAUTH_URL` et redéployer.
7. Settings > Deployment Protection : laisser la protection des déploiements de prévisualisation activée. Vercel construit aussi une prévisualisation pour chaque autre branche : comme les secrets sont réservés à Production, ces prévisualisations n'ont pas accès à la base.

`vercel.json` règle déjà deux choses :

- les fonctions tournent à Francfort, à côté de la base ;
- les tâches quotidiennes (Vercel Schedules, tâche `daily-jobs`) sont appelées chaque jour à 6 h, heure de Paris, avec jusqu'à 15 minutes de retard sur l'offre gratuite. Vercel envoie lui-même l'en-tête `Authorization: Bearer <CRON_SECRET>`. Ne pas remettre de champ `crons` à côté : la tâche tournerait deux fois.

**Vérifier :** Observability > Schedules montre `daily-jobs` ; la lancer une fois à la main (bouton de lancement, ou `vercel schedules invoke daily-jobs`), puis, connecté en administrateur, la carte « Tâches automatiques » de Paramètres montre une réussite.

### 6.7 Mettre en place les sauvegardes

Chaque nuit à 2 h 30 UTC, la tâche GitHub `backup.yml` copie la base avec `pg_dump`, la chiffre avec la clé **publique** `age`, puis l'envoie dans un stockage objet. GitHub ne voit jamais de sauvegarde en clair et ne peut pas en relire une : seule la clé privée, gardée par l'association, le permet.

1. **Clé de chiffrement**, sur un ordinateur (installer `age` avec `brew install age` ou `apt install age`) :
   ```bash
   age-keygen -o cle-sauvegarde.txt
   ```
   La ligne « public key: age1… » est la clé publique. Mettre tout le fichier dans le gestionnaire de mots de passe, l'imprimer pour le local, puis supprimer le fichier de l'ordinateur.
2. **Stockage objet** (exemple Scaleway) : créer un bucket privé dans la région `fr-par`, avec une règle de cycle de vie qui **supprime les objets après 30 jours**. Créer une clé d'API limitée au stockage objet.
3. **Dans GitHub**, Settings > Secrets and variables > Actions :

   | Type | Nom | Valeur |
   |---|---|---|
   | Secret | `BACKUP_DATABASE_URL` | Adresse **directe** de Neon |
   | Secret | `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY` | Clé d'API du stockage objet |
   | Variable | `BACKUP_AGE_RECIPIENT` | Clé publique `age1…` |
   | Variable | `BACKUP_S3_ENDPOINT` | Par exemple `https://s3.fr-par.scw.cloud` |
   | Variable | `BACKUP_S3_REGION` | Par exemple `fr-par` |
   | Variable | `BACKUP_S3_BUCKET` | Nom du bucket |
   | Variable | `BACKUP_PG_VERSION` | Version de PostgreSQL de Neon (6.4), `17` par défaut |
   | Variable | `BACKUP_ENABLED` | `true`, en dernier |

4. Actions > « Sauvegarde de la base » > **Run workflow**, puis vérifier qu'un fichier `asso-….dump.age` est apparu dans le bucket. En cas d'échec, GitHub prévient par email la personne qui a modifié la tâche en dernier.

**Restaurer** (à tester une fois avant l'ouverture, sur une base vide : un second projet Neon, ou une base locale ; issue 049). Il faut `age` et les outils PostgreSQL de la même version que Neon (`brew install postgresql@17`) :

```bash
age -d -i cle-sauvegarde.txt asso-2027-01-15T0230Z.dump.age > asso.dump
read -rs DATABASE_URL && export DATABASE_URL   # adresse DIRECTE de la base cible
pg_restore --no-owner --no-acl --clean --if-exists -d "$DATABASE_URL" asso.dump
rm asso.dump cle-sauvegarde.txt
unset DATABASE_URL
```

Pour remplacer la production par une sauvegarde : restaurer dans un nouveau projet Neon, vérifier les données, puis mettre ses adresses dans `DATABASE_URL` (Vercel) et `BACKUP_DATABASE_URL` (GitHub), et redéployer. Compter une heure, bien moins que les 4 heures promises.

### 6.8 Finir la mise en route

1. Emails : section 4 ter. Push : section 4 quater.
2. `config/association.json`, champ `host` : « Vercel Inc. (site, fonctions exécutées à Francfort) ; Neon (base de données, Francfort) ; sauvegardes chiffrées chez <stockage>, Paris ». Pousser sur `main` pour reconstruire.
3. Registre des traitements : y ajouter Vercel, Neon, GitHub, Brevo et le stockage objet comme sous-traitants.
4. Cocher la liste de la section 5.

### 6.9 Chaque mise à jour

1. Travailler sur une branche et attendre que la CI GitHub soit verte.
2. **Si la mise à jour contient une migration** (un nouveau dossier dans `prisma/migrations/`) :
   1. lancer une sauvegarde à la main (Actions > « Sauvegarde de la base » > Run workflow) et attendre qu'elle réussisse ;
   2. appliquer la migration depuis un ordinateur, sur le code de la branche :
      ```bash
      read -rs DATABASE_URL && export DATABASE_URL   # adresse DIRECTE
      npm run db:deploy
      unset DATABASE_URL
      ```
   Les migrations de ce projet ajoutent des tables ou des colonnes sans casser l'ancienne version : la migration passe donc **avant** la fusion.
3. Fusionner dans `main`. Vercel déploie tout seul en quelques minutes.
4. Vérifier : la page de connexion s'ouvre, une connexion marche, la carte « Tâches automatiques » est verte le lendemain.
5. **Revenir en arrière** si le site ne marche plus : Vercel > Deployments, choisir le déploiement précédent > Instant Rollback. Cela ne défait pas une migration : si la base elle-même est abîmée, restaurer la sauvegarde faite à l'étape 2.

### 6.10 Site de démonstration (facultatif)

Pour montrer l'application ou la faire tester sans données réelles, on peut créer un second site, totalement séparé de celui de l'association.

Quand `DEMO_MODE=true` :

- la page de connexion affiche un encadré « Site de démonstration » avec un compte par rôle (administrateur, professeur titulaire, professeur remplaçant, parent, élève), leur email et leur mot de passe ; un clic sur « Utiliser » remplit le formulaire ;
- aucun email ne part, même si Brevo est configuré : les adresses de démonstration n'appartiennent à personne.

Les comptes affichés sont ceux que crée le script de démonstration `prisma/seed.ts`. Ils sont définis à un seul endroit, `src/lib/demo.ts`, pour que la page et la base soient toujours d'accord.

**Mise en place :**

1. Créer un **second projet Neon** (6.4), jamais une branche de la base de l'association.
2. Remplir la base depuis un ordinateur, avec l'adresse **directe** de ce projet. Le script refuse une base distante tant qu'on ne lui a pas confirmé le nom exact de son serveur, pour qu'une adresse de production collée par erreur soit refusée :
   ```bash
   read -rs DATABASE_URL && export DATABASE_URL
   export DEMO_MODE=true SEED_DEMO_HOST="ep-xxxx.eu-central-1.aws.neon.tech"   # le nom d'hôte de l'adresse
   npm run db:reset-demo    # efface tout, applique les migrations, remet les données de démonstration
   unset DATABASE_URL DEMO_MODE SEED_DEMO_HOST
   ```
3. Créer un **second projet Vercel** sur le même dépôt (6.6), avec ses propres secrets : nouveaux `AUTH_SECRET` et `CRON_SECRET`, `DATABASE_URL` du projet Neon de démonstration, `DEMO_MODE=true`. Ne pas y mettre la clé Brevo, la clé privée push ni aucun secret du site de l'association.
4. Ne pas brancher de sauvegarde : rien n'y est à garder.

**Remettre à zéro** (un visiteur a changé un mot de passe ou supprimé des données) : relancer l'étape 2.

**Projet Vercel + Neon créé en juin 2026.** Sa base a été créée par l'ancienne commande de build (`prisma db push` puis seed à chaque déploiement), sans les migrations : elle ne suit pas le code actuel. S'il ne contient que des données de démonstration, en faire le site de démonstration :

- dans Vercel (Production), mettre dans `DATABASE_URL` la valeur de `POSTGRES_PRISMA_URL` créée par l'intégration Neon, et ajouter `DEMO_MODE=true`, `CRON_SECRET` et `NEXTAUTH_URL` ;
- lancer l'étape 2 avec l'adresse `DATABASE_URL_UNPOOLED` et `SEED_DEMO_HOST` égal à `PGHOST_UNPOOLED` ;
- redéployer.

Les variables `NEON_AUTH_BASE_URL` et `VITE_NEON_AUTH_URL` viennent de Neon Auth, que l'application n'utilise pas : on peut désactiver Neon Auth.

