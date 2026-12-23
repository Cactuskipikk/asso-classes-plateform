# Questions à trancher

Répondez directement sous chaque question, même en un mot (« OK » = recommandation acceptée). Une fois la réponse donnée, l'issue concernée est complétée puis passe de `blocked` à `backlog`.

## Réponses qui débloquent des issues

### Q1. Où l'application est-elle hébergée, et contient-elle déjà de vraies données ?
Débloque **048**, **049** et **057**.
À préciser : hébergeur du site, hébergeur et région de la base, présence de vraies familles, formule gratuite ou payante.
Recommandation : base PostgreSQL gérée, située dans l'Union européenne, avec sauvegardes incluses.

**Réponse (21/12/2026) :** l'application n'est pas encore déployée. 057 est donc close. Reste à choisir l'hébergeur (048, 049).

**22/12/2026 :** hébergeur pas encore choisi. Critères expliqués : base gérée dans l'UE, sauvegardes automatiques avec restauration à une date, chiffrement au repos, contrat de sous-traitance RGPD, tâches planifiées (031), coût. 048 et 049 restent bloquées en attendant ; le reste du travail n'en dépend pas. Tout est rassemblé dans `implementation/DEPLOYMENT.md`.

### Q2. Application native ou site installable ?
Débloque **051**, puis **030**.
Recommandation : commencer par un site installable sur téléphone. Une seule application à maintenir, sans passage par les stores. À reconsidérer si la présence dans l'App Store et Google Play est indispensable.

**Réponse (22/12/2026) :** site installable sur téléphone (icône, plein écran, notifications), une seule application ; pas d'application native pour l'instant.

### Q3. Quel service d'envoi d'emails, et depuis quelle adresse ?
Débloque **029**, puis **053**.
À préciser : nom de domaine de l'association, adresse d'expédition, compte existant éventuel.
Recommandation : un fournisseur européen et une adresse au nom de l'association.

**Réponse (22/12/2026) :** Brevo (français, données en Europe). Restent à fournir : le nom de domaine de l'association et l'adresse d'expédition, puis la configuration du domaine (SPF, DKIM, DMARC) par la personne qui héberge.

### Q4. Comment fonctionnent les cotisations ?
Débloque **022**, puis **034**.
À préciser : montants normal et réduit ; paiement au mois, au trimestre ou à l'année ; réduction pour plusieurs enfants ; mois dus (juillet et août ?).
Recommandation : cotisation mensuelle de septembre à juin, tarif fixé par élève pour l'année.

**Réponse (22/12/2026) :** proposer les trois rythmes (mois, trimestre, année), au choix de l'admin. Le tarif réduit est décidé par l'admin, élève par élève : il en accorde le droit et en fixe le montant. Pas de réduction automatique pour plusieurs enfants : l'admin l'accorde par le tarif réduit.

### Q5. Les 9 membres du bureau ont-ils besoin d'un compte ?
Débloque **036**.
Recommandation : non. Une simple liste de noms gérée par l'admin, avec un lien facultatif vers un compte existant.

**Réponse (22/12/2026) :** une liste de noms gérée par l'admin (nom, fonction, dates de mandat), avec un lien facultatif vers un compte existant. Les membres n'ont pas de compte ; seul l'admin saisit les réunions.

### Q6. Qu'est-ce que le « niveau » d'un élève ?
Débloque **020**.
Options : une appréciation générale (Acquis / En cours / En apprentissage), un niveau de type « Débutant / Intermédiaire », ou une note à chaque cours.
Recommandation : une appréciation générale avec les trois niveaux existants et un court commentaire.

**Réponse (22/12/2026) :** une appréciation générale par élève (Acquis / En cours / En apprentissage) avec un court commentaire, donnée par le professeur quand il le souhaite ; historique gardé ; le parent et l'élève voient la dernière et sa date.

### Q10. Quelles informations mettre dans la politique de confidentialité ?
Débloque **045**.
À préciser : nom officiel et adresse de l'association, responsable, email de contact, personne chargée de valider le texte.

**Réponse (21/12/2026) :** contenu laissé au choix du rédacteur ; la page est écrite. Restent à fournir : nom officiel, adresse, responsable et email de contact.

**22/12/2026 :** ces informations se remplissent dans `implementation/config/association.json` (voir `implementation/DEPLOYMENT.md`, section 2).

### Q11. Ajoute-t-on le « mot de passe oublié » ?
Débloque **053** (avec **029**). Ce n'est pas dans le brief.
Recommandation : oui. Sinon, chaque oubli devient une demande à l'admin.

**Réponse (22/12/2026) :** oui : lien par email, à usage unique et de courte durée ; chacun peut aussi changer son mot de passe dans Paramètres, et un parent celui de son enfant.

### Q15. Un professeur nommé admin garde-t-il son rôle de professeur ?
Concerne **041**.

**Réponse (22/12/2026) :** oui, il cumule. Il garde ses cours et passe de l'espace professeur à l'espace admin par le menu.

### Q16. Que fait la suppression des archives après 3 ans ?
Concerne **047**.

**Réponse (22/12/2026) :** anonymiser. Les élèves et parents qui ne sont plus revenus depuis sont anonymisés comme dans 046 ; présences et historique restent sans nom (les totaux ne bougent pas) ; les textes libres de l'année (notes de réunion, contenus et devoirs des séances, objectifs de progression) sont vidés. Un élève encore inscrit garde tout. Les paiements restent, noms figés.

## Précisions utiles, sans blocage

Sans réponse, l'hypothèse indiquée sera appliquée.

### Q7. Y a-t-il cours pendant les vacances scolaires et les jours fériés ?
Concerne **017**. Hypothèse : l'admin saisit lui-même les périodes de fermeture.

**Réponse :** hypothèse appliquée dans 017 (carte « Fermetures » des paramètres).

### Q8. Quelle est la récompense des 70 cours ?
Concerne **027**. Hypothèse : remise en main propre, puis cochée par l'admin. Les cours collectifs comptent.

**Réponse (22/12/2026) :** remise en main propre, cochée par l'admin, mais les cours collectifs ne comptent pas : seuls les cours de la classe comptent pour les 70 (à modifier dans 027, voir 059).

### Q9. Que faire pour les enfants sans adresse email ?
Concerne **007** et **043**. Le brief demande un email par enfant, mais certains élèves ont 6 ans.
Hypothèse : on suit le brief, email obligatoire et unique.
Recommandation : autoriser un identifiant simple à la place de l'email.

**Réponse (22/12/2026) :** reporté à la V1.1. D'ici là, on suit le brief : email obligatoire et unique pour chaque enfant.

### Q13. À partir de combien de minutes un élève est-il en retard ?
Concerne **014** et **013**, déjà livrées. Le brief (§4.2) compte le retard dès la première minute, sans tolérance.
Un professeur met quelques minutes à pointer sa classe : un élève à l'heure peut donc être noté en retard de 2 ou 3 minutes.
Hypothèse : on suit le brief, avec le bouton « Tous présents à l'heure » pour éviter ce cas.
Recommandation : tolérance de 5 minutes.

**Réponse (21/12/2026) :** 10 minutes, réglables par l'admin. Fait. Précision : seul le professeur badge, et la tolérance s'applique à son badge ; les élèves sont seulement présents ou absents (058).

### Q12. Faut-il importer les données actuelles (papier et Excel) ?
Hors brief, aucune issue créée. Hypothèse : non. Si oui, fournir un exemple de fichier sans données réelles.

**Réponse (22/12/2026) :** pas d'import : saisie à la main (les familles s'inscrivent, l'admin valide). L'historique sera repris plus tard, par un agent, hors de l'application.

### Q14. Après l'effacement d'un enfant, que garder de ses paiements ?
Concerne **046**, livrée avec une hypothèse. Le brief demande d'anonymiser, mais une association doit en général garder ses pièces comptables (souvent 10 ans).
Hypothèse appliquée : les montants, dates et types de paiement restent, rattachés à l'enfant anonymisé ; la note libre est effacée et le lien avec la famille est coupé. Les totaux ne changent pas, mais on ne sait plus qui a payé.
À confirmer avec le trésorier : la comptabilité a-t-elle besoin du nom du payeur dans l'application, ou les reçus papier suffisent-ils ?

**Réponse (22/12/2026) :** garder les noms. Les paiements gardent le nom de l'enfant et du payeur après l'effacement, pendant 10 ans.
