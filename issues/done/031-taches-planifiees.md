# 031 - Exécuter des tâches planifiées

**Priorité :** P2 - Normale  
**Taille :** M

## Dépendances

**Dépend de :**
- **014** : Fiabiliser le calcul automatique des retards
- **028** : Centraliser la création et l'envoi des notifications

**Débloque :**
- **033** : Envoyer les rappels de cours à J-1 ou J-2
- **034** : Alerter l'admin des impayés de 2 mois
- **047** : Supprimer les archives après 3 ans

## Consigne d'origine

§4.8, §4.9, §4.10 et §7.2 demandent des alertes, rappels et suppressions « automatiques ».

## État actuel

Aucun mécanisme : tout est calculé à l'affichage.

## Spécification

- Une route interne protégée par un secret, appelée une fois par jour par l'hébergeur ou un planificateur externe.
- Un registre des tâches : date, résultat, erreurs.
- Chaque tâche peut être relancée sans doublon et rattrape un jour manqué.
- Utiliser le fuseau du centre.

## Critères d'acceptation

- Sans le secret : accès refusé.
- Deux exécutions le même jour produisent le même résultat qu'une seule.
- Une tâche en erreur n'empêche pas les autres.

## Réalisation (22/12/2026)

- **Registre des tâches** ([jobs.ts](../../implementation/src/lib/jobs.ts)) : chaque tâche reçoit le jour (fuseau du centre) et renvoie un court bilan. Les issues 033, 034 et 047 y ajouteront les leurs.
- **Deux tâches pour commencer** :
  - nettoyage des compteurs anti-abus expirés (ils gardent une adresse codée) ;
  - rappels des demandes d'effacement : notification aux admins à 7 jours de l'échéance (« Effacement à traiter bientôt »), puis une fois l'échéance dépassée (« Effacement en retard »). Chaque rappel n'est envoyé qu'une fois. L'effacement supprime aussi ces rappels, qui portent le nom de l'enfant.
- **Journal** : table `JobRun`, une ligne par tâche et par jour (unique), avec état, bilan et erreur (migration `20261222110000_job_runs`).
  - Lancer deux fois le même jour ne refait rien ; deux appels simultanés n'exécutent la tâche qu'une fois.
  - Un jour manqué est rattrapé au lancement suivant, dans la limite de 7 jours.
  - Une tâche en erreur n'empêche pas les autres ; elle est réessayée au lancement suivant. Une tâche bloquée plus d'une heure est considérée comme interrompue.
- **Déclenchement**, au choix de l'hébergeur :
  - route `GET` ou `POST /api/cron/daily`, avec l'en-tête `Authorization: Bearer <CRON_SECRET>` (comparaison en temps constant). Sans secret configuré (ou s'il fait moins de 16 caractères), la route répond 503 ; elle répond 500 si une tâche a échoué, pour que le planificateur alerte ;
  - commande `npm run jobs:daily` pour une crontab.
  - Mode d'emploi : [DEPLOYMENT.md](../../implementation/DEPLOYMENT.md), section 4 bis.
- **Suivi** : dans Paramètres, la carte « Tâches automatiques » donne la dernière réussite de chaque tâche, signale un échec et avertit si rien n'a tourné depuis 2 jours.
- **Tests** : [jobs.test.ts](../../implementation/tests/api/jobs.test.ts) (7 cas : secret, double lancement, rattrapage, échec isolé et réessayé, nettoyage, rappels) ; e2e dans [settings.spec.ts](../../implementation/e2e/settings.spec.ts).

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
