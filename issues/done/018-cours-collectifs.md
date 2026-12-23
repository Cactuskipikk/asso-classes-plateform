# 018 - Rendre les cours collectifs réellement collectifs

**Priorité :** P2 - Normale  
**Taille :** M

## Dépendances

**Dépend de :**
- **003** : Séparer déploiement, migrations et données de test
- **012** : Réparer « Mes cours » pour les professeurs et les élèves

**Débloque :**
- Aucune

## Consigne d'origine

§3.2 et §4.3 : « L'admin peut créer un cours collectif concernant tous les élèves (toutes classes confondues). »

## État actuel

La case « collectif » est enregistrée, mais aucune route ne la lit. Une classe reste obligatoire et seuls ses élèves sont concernés.

## Spécification

- Rendre la classe facultative pour un cours collectif, obligatoire sinon.
- Le pointage affiche tous les élèves actifs, avec recherche (environ 130 noms).
- Le cours apparaît chez tous les élèves et parents, et compte dans le compteur de 70 cours.
- Adapter les écrans, exports et statistiques qui supposent une classe.

## Critères d'acceptation

- Un élève de n'importe quelle classe voit le cours et peut y être pointé.
- Exports et tableaux de bord fonctionnent avec un cours sans classe.

## Réalisation (22/12/2026)

- **Règle** : un cours collectif n'a pas de classe ; un cours normal en exige une. Le cours collectif concerne tous les élèves actifs inscrits dans une classe de l'année. Un élève sans classe (en attente, ou sorti à la clôture) n'en fait pas partie. Une seule fonction le décide : `courseStudentsWhere` dans [access.ts](../../implementation/src/lib/access.ts). Le pointage, les notifications, la liste du professeur et son tableau de bord s'en servent tous.
- **Création** : la case « Cours collectif » est en tête du formulaire ; cochée, elle masque le choix de la classe. Si une classe est envoyée avec un cours collectif, elle est ignorée. La modification d'un cours vérifie maintenant aussi la classe (existante, de la même année), ce qu'elle ne faisait pas.
- **Pointage** : le registre est chargé par cours (`/api/students?courseId=`) et non plus par classe, remplaçants compris. Pour un cours collectif :
  - recherche par nom, sans tenir compte de la casse ni des accents, avec le nombre d'élèves affichés ;
  - pas de bouton « Tous présents », qui ne veut rien dire pour un cours ouvert à tous ;
  - un élève non marqué n'est pas compté absent, et la clôture ne réclame pas de pointer tout le monde.
- **Visibilité** : le cours apparaît chez tous les parents et élèves. Son professeur voit tous les élèves inscrits et les coordonnées de leurs parents, comme pour une classe. Les présences comptent dans le compteur de 70 cours.
- **Affichage** : « Cours collectif » remplace le nom de classe partout (planning avec une couleur propre, pointage, séance, tableaux de bord, fiche enfant, suivi, remplacements). Les notifications d'annulation et de remplacement partent à toutes les familles, et le texte devient « Le cours collectif du… » dans chaque langue.
- **Exports** : « Collective course » dans le classeur Excel, « Cours collectif » dans le PowerPoint, où ces cours sont regroupés sur une ligne.
- **Clôture d'année** : le cours collectif est recopié sans classe dans l'année suivante.
- **Base** : `CourseSchedule.classId` devient facultatif (migration `20261222100000_collective_courses`). La suppression d'une classe encore utilisée par un cours reste refusée.
- **Tests** : [collective.test.ts](../../implementation/tests/api/collective.test.ts) (8 cas) et e2e [collective.spec.ts](../../implementation/e2e/collective.spec.ts), sur téléphone : formulaire, registre de deux classes, recherche « YÜS » qui trouve Yusuf, pointage enregistré.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
