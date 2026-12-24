# Base Neon et cache Cloudflare R2 (24/12/2026)

But : ne plus dépasser les 5 Go de sortie mensuels de Supabase gratuit.

## Variables (Vercel, Preview branche `test` d'abord)

| Variable | Effet |
|---|---|
| `NEON_DATABASE_URL` | Chaîne de connexion Neon. Permet la copie Supabase → Neon. |
| `ENGINEERING_DB_PROVIDER=neon` | L'app lit et écrit dans Neon au lieu de Supabase. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Active le cache R2 des lectures fréquentes. |

Sans ces variables, rien ne change : l'app reste sur Supabase.

## Fonctionnement

- `server/neonDatabase.js` + `server/postgrestSql.js` : traduisent les appels de style PostgREST
  (`supabaseRequest`) en SQL paramétré pour Neon. Résultats en JSON produits par Postgres.
- `server/r2Cache.js` : chaque table suivie a une version dans R2 (`gmao/v/<table>`), changée à chaque
  écriture de l'app ; une lecture GET est servie depuis R2 tant que la version n'a pas changé (10 min max).
- Les fichiers (Storage, buckets `projets` et `pieces`) restent sur Supabase pour l'instant.

## Copie Supabase → Neon (admin, jamais en production)

`POST /api/admin/neon/copie?etape=structure`, puis `etape=donnees`, puis `etape=finaliser`.
`GET /api/admin/neon/etat` donne l'état. Supabase est seulement lu (fonction additive
`public.engineering_export_private()` pour les 3 tables de `engineering_private`).
L'étape `donnees` vide les tables NEON avant de copier ; elle est refusée si Neon est la base active.

Attention : une fois le test sur Neon, ses écritures ne vont plus dans Supabase (et la production
n'écrit pas dans Neon). Refaire la copie juste avant la bascule de la production.
