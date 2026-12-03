# SOPHAL Stock Pro access assignments — rollout status

## Implemented on `feature/gestion-stock-integration`

- Admin-only Engineering API under `/api/stock/access`.
- Per-user assignments keyed by the existing Engineering `effectif.id` and username.
- Fixed tenant allowlist: SOPHAL company UUID `496c6d2b-df22-4859-af96-48196b0a39c3`.
- Per-module action permissions for the 18 Stock Pro module keys.
- Warehouse assignment field restricted to active SOPHAL warehouse UUIDs returned by Stock Pro.
- Browser receives no service-role keys.
- Missing durable-store or Stock Pro read configuration returns 503; it does not fall back to local `/tmp` storage.
- The UI marks the Stock Pro identity as not linked. Enabling an assignment is not equivalent to granting an effective Stock Pro login.
- Route registration is present in `server/server.js`.

## Engineering Supabase database

Migration file: `database/migrations/20261203_engineering_stock_access.sql`

**Applied and verified on 2026-12-03** to the correct Engineering project:
- Project ref: `ceetfduiikmnbahpmxbp`
- URL: `https://ceetfduiikmnbahpmxbp.supabase.co`
- Table: `public.engineering_stock_access`
- RLS enabled; access revoked from `anon` and `authenticated`; server `service_role` required.
- Table exists and currently contains zero assignment rows.

This migration did not modify Gestion Stock Pro.

## Required server environment

- `SUPABASE_URL=https://ceetfduiikmnbahpmxbp.supabase.co`
- `ENGINEERING_DB_SERVICE_ROLE_KEY`: rotated server-only secret for Engineering Supabase.
- `STOCK_PRO_SERVICE_ROLE_KEY`: server-only secret for Gestion Stock Pro, currently used for SOPHAL warehouse lookup and future verified identity checks.

Never expose either secret to Vite/client variables, source control, or browser responses. The previously pasted Engineering secret must be revoked/rotated; do not reuse it.

## SSO status — not active yet

The current code intentionally fails closed. There is no complete SSO ticket exchange or Stock Pro session issuance. The Engineering API can save access assignments, but the current save route does not link a Stock Pro Auth UUID; the UI has no verified account-linking workflow. The readiness endpoint therefore must remain blocked.

To activate SSO safely, all of these are still required:

1. Configure the above server-only secrets in the correct Engineering Vercel project (Preview first); the currently connected Vercel workspace has not yet been confirmed to own this Engineering project.
2. Verify each Engineering user against an existing Stock Pro Auth user UUID and active SOPHAL membership. Do not map by username/name alone.
3. Implement a short-lived, single-use, audience-bound SSO exchange and Stock Pro-side redemption/session establishment. Never put the Engineering session token in Stock Pro or browser storage as a substitute for a Stock Pro session.
4. Enforce the stored module/action permissions and warehouse scope server-side on every Stock Pro-backed request.
5. Keep stock mutations on Stock Pro's existing audited atomic RPCs; viewing/scanning must not decrement quantities.
6. Test denied cross-company, unlinked, disabled, expired/replayed ticket, missing module permission, and missing warehouse scope cases.

No Stock Pro database schema, Auth users, RLS policies, functions, or permissions have been changed. Creating Stock Pro Auth accounts or changing Stock Pro Auth/RLS/database behavior requires separate explicit approval. No Production deployment or PR merge was performed.
