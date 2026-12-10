# Environnement de test Engineering

| | Production | Test |
|---|---|---|
| URL | https://engineering-1rb3.vercel.app | https://engineering-1rb3-test.vercel.app |
| Branche Git | celle publiée en production (voir Vercel) | `test` |
| Projet Vercel | `engineering-1rb3` (cible Production) | `engineering-1rb3` (cible Preview, branche `test`) |
| Base Supabase | projet Engineering | **la même** |
| SESSION_SECRET | propre à la production | propre au test (sessions séparées : se reconnecter sur chaque URL) |

## Cycle de travail

1. Développer sur `test` (ou sur une branche issue de `test`, fusionnée ensuite dans `test`).
2. Déployer la branche `test` en Preview sur `engineering-1rb3` ; l'URL fixe pointe sur ce déploiement.
3. Merouane teste, on corrige, on redéploie le test.
4. Quand Merouane donne son accord explicite, publier la même version en production
   (cible Production du projet `engineering-1rb3`). L'équipe reçoit la mise à jour automatiquement.
5. Après la mise en production, remettre `test` à niveau si besoin.

## Règle Supabase

Changements de structure uniquement **additifs et rétro-compatibles** (voir `CLAUDE.md`) :
jamais de suppression ou de renommage de table/colonne utilisée par la production, jamais de `TRUNCATE`
ni de réinitialisation, sans accord explicite de Merouane.

## Retour arrière

Si une mise en production pose problème, Vercel permet de revenir instantanément au déploiement
de production précédent (Instant Rollback).
