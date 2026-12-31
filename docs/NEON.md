# Base Neon (24/12/2026, repris le 31/12/2026)

But : ne plus dépasser les 5 Go de sortie mensuels de Supabase gratuit. R2 a été abandonné (décision
de Merouane le 31/12) : seule la base passe sur Neon. Hébergement : Vercel (workers.dev est bloqué
sur le réseau de Merouane).

## Variables (Vercel, Preview branche `test` d'abord)

| Variable | Effet |
|---|---|
| `NEON_DATABASE_URL` | Chaîne de connexion Neon. Permet la copie Supabase → Neon. |
| `ENGINEERING_DB_PROVIDER=neon` | L'app lit et écrit dans Neon au lieu de Supabase. |

Sans `ENGINEERING_DB_PROVIDER=neon`, rien ne change : l'app reste sur Supabase.
Les fichiers joints (Storage, buckets `projets` et `pieces`) restent sur Supabase : la clé serveur
Supabase reste donc nécessaire pour eux.

## Fonctionnement

- `server/neonDatabase.js` + `server/postgrestSql.js` : traduisent les appels de style PostgREST
  (`supabaseRequest`) en SQL paramétré pour Neon. Résultats en JSON produits par Postgres.
- Mots de passe : avec Neon, bcrypt est calculé par la base (pgcrypto, fonctions
  `gmao_verifier_mots_de_passe` et `gmao_hacher_mot_de_passe`).
- `server/neonSchema.js` : structure de la base, générée par `neon/build-schema.mjs` à partir du
  résultat de `neon/extract-ddl.sql` exécuté sur Supabase. À régénérer si la structure Supabase change.

## Copie Supabase → Neon (admin, jamais en production)

Centre de contrôle → panneau « Copie vers Neon » (visible seulement si `NEON_DATABASE_URL` est définie
et Neon pas encore actif), ou `POST /api/admin/neon/copie?etape=structure|donnees|finaliser`.
Supabase est seulement lu (fonction additive `public.engineering_export_private_page()` pour les tables
de `engineering_private`). L'étape `donnees` vide les tables NEON avant de copier ; elle est refusée si
Neon est la base active.

Attention : une fois le test sur Neon, ses écritures ne vont plus dans Supabase (et la production
n'écrit pas dans Neon). Refaire la copie juste avant la bascule de la production.
