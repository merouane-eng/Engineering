# SOPHAL-only Engineering stock access

## Target tenant

- Company: `Sophal SPA`
- Company ID: `496c6d2b-df22-4859-af96-48196b0a39c3`
- Supabase project: `kguywkmfiddztkpotmbo`
- Target application branch: `feature/gestion-stock-integration`
- This integration must never select another company implicitly. The company ID is a server-side allowlist value, not a browser-supplied filter.

## Intended capability

Engineering is the operational entry point for SOPHAL stock workflows:

- Read products, categories, warehouses, locations, balances, lots and serials.
- Create and edit permitted product and stock master data.
- Process purchase receipts, issues, returns, reservations and spare-part requests.
- Create, approve, dispatch and receive transfers according to the source workflow.
- Perform inventory counts and adjustments through the existing audited stock operations.
- Link spare-part issues to Engineering equipment, work orders and preventive-maintenance jobs.
- Show stock movements and audit history.

## Authorization contract

A request is permitted only when all checks pass:

1. The Engineering session is valid and the authenticated Engineering user is resolved server-side.
2. A server-maintained identity mapping resolves that user to one active Supabase Auth user.
3. That Auth user has an active `company_members` membership for the SOPHAL company ID above.
4. The user's `user_module_permissions` row for the requested module permits the exact action (`can_view`, `can_create`, `can_edit`, `can_delete`, `can_approve`, `can_issue`, `can_receive`, `can_transfer`, or `can_inventory`).
5. Any warehouse, unit, service, department, equipment and location scopes are checked on the server.
6. The existing Supabase RLS policies and stock RPCs remain authoritative. Approval, transfer, receipt, issue and inventory mutations must use the existing transactional RPCs rather than direct table writes.
7. Engineering's own role must also permit the action; effective access is the intersection of Engineering permissions and SOPHAL permissions.
8. Mutations carry an idempotency key and are recorded with actor, company, operation, source work order/equipment where relevant, and resulting stock movement.

## Explicit deny conditions

- No valid identity mapping, inactive membership, missing permission, missing warehouse scope, expired session, replayed SSO code, or ambiguous tenant means deny.
- Never trust a company ID, user ID, role, warehouse ID, or permission sent by the browser.
- Never use the Supabase anon/publishable key as a user's bearer identity.
- Never expose a service-role key or copy the Engineering session token into Supabase.
- Never fall back to another company or to unscoped stock queries.
- Never bypass the existing approval and stock movement RPCs.

## Current implementation status (2026-12-02)

- SOPHAL company was located by a read-only query.
- `company_members` and `user_module_permissions` structures were inspected read-only.
- Engineering has a fail-closed `GET /api/stock/readiness` gate and automated tests.
- Preview deployments for the current integration branch report success.
- The current Engineering server still uses the anon key as a bearer for legacy Supabase requests; this is not a valid user identity boundary.
- No approved Engineering-user to Supabase-Auth-user mapping is configured.
- No SSO broker, one-time exchange code, or server-side permission enforcement for stock operations is implemented.
- Therefore real stock reads and writes must remain disabled until the identity mapping and broker are configured and security tests pass.

## Activation sequence

1. Agree and configure the Engineering-user to Supabase-Auth-user mapping for SOPHAL members only.
2. Implement the server-side, short-lived, one-time, audience-bound SSO exchange.
3. Validate active SOPHAL membership and per-module action permissions on every request.
4. Enforce warehouse and organizational scopes and use only existing audited RPCs for mutations.
5. Add tests for cross-company denial, inactive membership, missing permissions, warehouse denial, expiry, replay, idempotency and audit attribution.
6. Enable read-only products/categories/warehouses/balances first; then enable each write workflow only after its transaction tests pass.

## Change boundary

This plan does not authorize or perform Supabase schema, Auth, key, policy, function, data, or production Worker changes. It does not grant permissions to every SOPHAL member. Existing per-user permissions remain authoritative. Implementation stays on `feature/gestion-stock-integration`; do not merge to `main` or deploy production without separate approval.
