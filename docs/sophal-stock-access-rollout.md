# SOPHAL Stock Pro integration — rollout status

## Access governance

- SOPHAL is the only enabled company scope for this integration.
- Only Engineering administrators (the `parametres` module is admin-only in the server role policy) can list, create, update, enable, or disable Stock Pro access assignments through `/api/stock/access`.
- Engineering administrators assign each user's existing Stock Pro Auth identity, SOPHAL warehouse(s), module(s), and allowed actions from **Paramètres → Configurer Stock Pro**.
- No automatic warehouse assignment is performed. Users without an explicit active warehouse assignment remain disabled for SSO until an Engineering administrator assigns one.
- A user without an existing Stock Pro Auth account and active SOPHAL membership cannot be linked. This integration never creates, deletes, or edits Auth users.
- Admins must grant only the minimum module/action scope needed. Effective Stock Pro access is the intersection of the Engineering assignment and the user's existing SOPHAL module permissions and warehouse access.
- Stock Pro access is disabled when the Engineering assignment is disabled, the identity is not linked, the assignment has no `can_view` module, or no active SOPHAL warehouse is assigned.
- The Stock Pro API revalidates existing Auth identity, active SOPHAL membership, and active SOPHAL warehouse IDs before saving an enabled assignment. Admin-only access is enforced server-side, not only by hiding UI controls.

## Engineering implementation

- Branch: `feature/gestion-stock-integration`.
- Admin-only access API: `GET /api/stock/access/users`, `GET /api/stock/access/warehouses`, and `PUT /api/stock/access/users/:id`.
- Durable per-user assignments are keyed by the existing Engineering `effectif.id`; username resolution must be unique and fails closed on duplicates.
- Module/action permissions cover the 18 Stock Pro modules and supported actions.
- Warehouse IDs are validated against active SOPHAL warehouses only.
- `POST /api/stock/access/sso-ticket` creates a short-lived HS256 ticket with SOPHAL audience/company, existing Auth UUID, module permissions, warehouse IDs, issued/expiry times, and a random one-time nonce.
- The signed bearer ticket is exchanged server-to-server with the Stock Pro Edge Function and is never returned to the browser. The browser receives only a short-lived callback URL/hash.
- Opening Gestion de stock starts SSO and embeds the Stock Pro workspace in the Engineering shell. Engineering machine/WO context can be passed as prefill hints for a spare-part request.
- Service-role credentials and the shared SSO secret remain server-side only.

## Existing account mappings

- 8 existing Engineering users are enabled and linked to existing active SOPHAL Auth accounts (3 Engineering administrators and 5 other users).
- 5 additional existing SOPHAL Auth identities are linked but remain disabled pending an explicit warehouse assignment by an Engineering administrator.
- 2 Engineering administrator identities do not yet have matching existing Stock Pro Auth accounts; no accounts were created for them.
- Three mapped Engineering administrators have Stock Pro company-admin membership and access to both currently active SOPHAL warehouses.
- These mappings do not modify stock quantities, products, reservations, movements, or spare-part request records.

## Supabase configuration

### Engineering project

- Project ref: `ceetfduiikmnbahpmxbp`.
- `public.engineering_stock_access` is applied with RLS enabled and access revoked from `anon` and `authenticated`; the server service role is required.

### Gestion Stock Pro project

- Project ref: `kguywkmfiddztkpotmbo`.
- Private tables: `private.engineering_sso_identities` and `private.engineering_sso_used_nonces`.
- Service-role-only RPCs: `admin_set_engineering_sso_identity`, `resolve_engineering_sso_identity`, and `consume_engineering_sso_nonce`.
- Edge Function `engineering-sso-exchange` is active at version 6. It validates the signed ticket, SOPHAL scope, expiry, one-time nonce, exact existing Auth mapping, active SOPHAL membership, and intersects the Engineering permissions with existing Stock Pro module and warehouse permissions.
- The function exchanges only an existing Auth identity; it does not create a user.

## Preview deployment and verification

- Engineering Vercel project: `engineering-1rb3`.
- Preview branch: `feature/gestion-stock-integration`.
- Latest recorded Engineering preview: `https://engineering-1rb3-9uw0n5i80-merouane4.vercel.app` (deployment `dpl_A4Jh6HTNgvjsG8tjrnXsDJEzv9tG`, state READY).
- Stock Pro callback preview: `https://gestion-stock-pro-git-feature-engineering-soph-dced17-amine-gnn.vercel.app` (deployment `dpl_C1BsZKnXCA9urg8V6SUxjeKiRaLh`, state READY).
- Engineering Preview environment has the required server-side secret variables and the callback URL configuration. The user confirmed that the matching `ENGINEERING_SSO_SHARED_SECRET` is configured in Stock Pro Edge Function secrets. Secret values are not stored in this document.
- The unauthenticated readiness endpoint returned HTTP 401 as expected. This confirms the deployed route is protected, but it is not an end-to-end authenticated SSO test.
- End-to-end login, iframe navigation, and camera scanning still require a real browser test using an enabled account.
- Exact equipment-tag matching is enforced by the Stock Pro callback. If there is no unique active SOPHAL equipment match, the form does not guess or preselect an equipment record.

## Safety and rollout boundary

- Do not assign warehouses automatically; Engineering administrators make those assignments explicitly.
- Do not create Auth users as part of this integration.
- Do not bypass Stock Pro's existing audited stock issue/receive operations.
- No Production deployment, Production environment change, or merge to the default branch has been performed or is authorized by this rollout.
