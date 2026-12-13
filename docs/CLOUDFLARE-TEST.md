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

- Worker Cloudflare `engineering-test`, dépôt merouane-eng/Engineering, branche de production `test` (builds de preview désactivés).
- Commande de build : `npm run build` — commande de déploiement : `npx wrangler deploy`.
- Variables publiques (URL et clé anon Supabase, clé publique VAPID) : déjà dans `wrangler.jsonc`.
- Secrets à saisir dans Cloudflare : `ENGINEERING_DB_SERVER_KEY` (clé secrète Supabase), `SESSION_SECRET`
  (≥ 32 caractères, propre à Cloudflare), `ENGINEERING_REFERENCES_SECRET` et `VAPID_PRIVATE_KEY` (copiés depuis Vercel).
- Forfait gratuit choisi par Merouane : limite de 10 ms de CPU par requête, la connexion (bcrypt) peut la dépasser.

## Test local

`npx wrangler dev` avec un fichier `.dev.vars` contenant les secrets ci-dessus (jamais commité).
