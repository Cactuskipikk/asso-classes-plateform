# 021 - Accepter le tarif gratuit à 0 €

**Priorité :** P1 - Haute  
**Taille :** S

## Dépendances

**Dépend de :**
- Aucune

**Débloque :**
- **022** : Rattacher un tarif à chaque élève et fiabiliser les impayés

## Consigne d'origine

§4.8 : « Types de tarification : normal, réduit, gratuit (0 €). »

## État actuel

`paymentSchema` exige un montant supérieur à zéro : un paiement gratuit est refusé avec une erreur 400 (confirmé), et l'écran n'affiche pas l'erreur.

## Spécification

- Gratuit : montant forcé à 0. Normal et réduit : montant strictement positif.
- Masquer le champ montant quand « gratuit » est choisi.

## Critères d'acceptation

- Un règlement gratuit à 0 € est enregistré.
- Un tarif normal à 0 € est refusé avec un message clair.

## Réalisation (21/12/2026)

- Tarif gratuit : montant forcé à 0 €, quel que soit le montant envoyé. Normal et réduit : montant strictement positif.
- Le champ montant disparaît quand « gratuit » est choisi. En cas d'échec, un message s'affiche et la saisie est conservée.
- Tests : `tests/api/payments.test.ts`.

---
Source : [project-brief.md](../../bmad/project-brief.md). Principes communs et définition de « terminé » : [README.md](../README.md).
