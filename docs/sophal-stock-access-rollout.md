# SOPHAL Stock Pro access assignments — rollout status

## Implemented on `feature/gestion-stock-integration`

- Admin-only Engineering API under `/api/stock/access`.
- Per-user assignments keyed by the existing Engineering `effectif.id` and username.
- Fixed tenant allowlist: SOPHAL company UUID `496c6d2b-df22-4859-af96-48196b0a39c3`.
- Per-module action permissions for the 18 Stock Pro module keys.
- Warehouse assignment field restricted to warehouse UUIDs supplied by the SOPHAL Stock Pro lookup.
- Browser receives no service-role keys.
- Missing durable-store or Stock Pro read configuration returns 503; it does not fall back to local `/tmp` storage.
- The UI explicitly marks the Stock Pro identity as not linked. Enabling an assignment is not equivalent to granting an effective Stock Pro login.

## Database migration

Migration file: `database/migrations/20261203_engineering_stock_access.sql`

It creates one server-managed table, `public.engineering_stock_access`, in the **Engineering Supabase project only**. RLS is enabled; access is revoked from `anon` and `authenticated`; the server's `service_role` key is required.

**Not applied yet.** The connected Supabase account currently exposes a project named `stylepro-manager`, which does not match the Engineering application database. Do not apply this migration to that project or to Gestion Stock Pro. First verify the exact Supabase project referenced by Engineering's deployed `SUPABASE_URL`.

## Required server environment

- `ENGINEERING_DB_SERVICE_ROLE_KEY`: service-role key for the verified Engineering Supabase project. Server-only.
- `STOCK_PRO_SERVICE_ROLE_KEY`: read-only-in-practice service-role credential for the Gestion Stock Pro project, used only by the server to list active SOPHAL warehouses. Server-only.

The Engineering project URL is read from the existing `SUPABASE_URL`. The Stock Pro project URL is pinned in the server module to `https://kguywkmfiddztkpotmbo.supabase.co`.

Never expose either key to Vite/client variables or browser responses. Prefer a dedicated restricted server credential if the platform supports it.

## Remaining before effective login

1. Verify Engineering's exact Supabase project reference and apply the migration there.
2. Configure the two server-only environment variables in the **Preview** environment.
3. Verify the SOPHAL warehouse lookup and assignment persistence.
4. Implement a verified identity bridge from each Engineering username/user ID to an existing or newly provisioned Stock Pro Auth UUID. Username text alone is not an Auth identity.
5. Enforce the stored module and warehouse permissions in every Stock Pro-backed endpoint and in the SSO exchange.
6. Add the user-provisioning workflow only after separately approving changes to Gestion Stock Pro Auth/account provisioning.

No Stock Pro database schema, Auth users, RLS policies, functions, or permissions were changed by this work. No Production deployment was performed.
