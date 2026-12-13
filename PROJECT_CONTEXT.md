# PROJECT_CONTEXT — Engineering GMAO (contexte technique compact)

- Dépôt `merouane-eng/Engineering`. Travail sur la branche `test` → https://engineering-1rb3-test.vercel.app (Preview du projet Vercel `engineering-1rb3`). Production : uniquement sur accord explicite de Merouane.
- Client React 18 + Vite (`client/src`), API Express (`server/server.js`, servie par `api/index.js`), base Supabase partagée test/prod (`ceetfduiikmnbahpmxbp`) via PostgREST avec la clé serveur. Règles de schéma : voir `CLAUDE.md` (ajouts uniquement).
- Authentification et droits : comptes Engineering (`effectif`), droits par module/action dans `client/src/accessPolicy.js` (partagé client/serveur), réglables dans Paramètres › Autorisations.

## Module Stock (13 déc 2026, branche test)

- Tables `public.stk_*` (migration `supabase/migrations/20261213150000_stock_module.sql`), RLS activé sans policy, aucun accès anon/authenticated. Le schéma `stock_pro` (ancienne application) n'est pas utilisé ni modifié.
- Toute variation de stock passe par la fonction SQL `public.stk_appliquer(p_ops, p_utilisateur, p_transition)` : transaction unique, verrou par pièce/magasin, clé d'idempotence (`stk_cles`), contrôle disponible = physique − réservé, transition de statut gardée, journal `stk_mouvements`.
- API : `server/stock.js` (`/api/stock/*`). Intégrations : réalisation PM (`stock_conso`, consommation réelle), clôture/suppression de WO (libération des réservations), Accueil (`/api/stock/overview`).
- Interface : `client/src/stock/` (module Stock à onglets, section Stock de l'Accueil `StockHome.jsx`, consommation PM `PmStockConsumption.jsx`). QR pièce : `/?p=<référence>`.
- Droits : lignes `stock`, `stock_mouvements`, `stock_magasins`, `stock_transferts`, `stock_inventaire` (Voir / Ajouter / Modifier, sens détaillé dans `STOCK_RIGHTS`). Les opérations sur un magasin exigent qu'il soit affecté à une unité de l'utilisateur (ou qu'il en soit responsable) ; l'admin a tous les magasins.
- Exclus volontairement : achats, fournisseurs, prix, valorisation.
- Tests : `tests/stock.test.mjs`, `tests/stock-routes.test.mjs`.
