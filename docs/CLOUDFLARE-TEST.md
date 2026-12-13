# Essai d'hébergement du TEST sur Cloudflare Workers

Vercel reste en place (prod et test). Cloudflare est un essai en parallèle.
La base reste Supabase (la même que le test Vercel).

## Fichiers

- `wrangler.jsonc` : configuration du Worker `engineering-test` (sans effet sur Vercel).
- `cloudflare/worker.js` : lance le même handler Express que `api/index.js` (Vercel).
- `cloudflare/sqljs.js` : fournit le fichier WebAssembly de sql.js au Worker.
- `cloudflare/iconv-lite.js` : remplace iconv-lite (body-parser) qui plante dans le bundle Workers.

Les fichiers statiques (`client/dist`) sont servis directement par Cloudflare ;
seules les routes `/api/*` passent par le Worker.

## Déploiement (Workers Builds, relié à GitHub)

- Dépôt : merouane-eng/Engineering, branche `test`.
- Commande de build : `npm run build` — commande de déploiement : `npx wrangler deploy`.
- Secrets à recopier depuis Vercel (Preview / branche test) : `SESSION_SECRET` (celui du test, ≥ 32 caractères,
  différent de la prod), `ENGINEERING_DB_SERVER_KEY` (ou `ENGINEERING_DB_SERVICE_ROLE_KEY`), `SUPABASE_ANON_KEY`,
  `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, et `ENGINEERING_REFERENCES_SECRET` s'il existe.
- Le forfait Workers Paid (5 $/mois) est nécessaire : la connexion (bcrypt) et le chargement du cache
  dépassent la limite de 10 ms de CPU du forfait gratuit.

## Test local

`npx wrangler dev` avec un fichier `.dev.vars` contenant les secrets ci-dessus (jamais commité).
