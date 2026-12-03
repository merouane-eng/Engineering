# SOPHAL Stock Pro access assignments — rollout status

## Engineering-side changes on `feature/gestion-stock-integration`

- Admin-only Engineering API under `/api/stock/access`.
- Per-user assignments keyed by the existing Engineering `effectif.id` and username.
- Fixed tenant allowlist: SOPHAL company UUID `496c6d2b-df22-4859-af96-48196b0a39c3`.
- Per-module action permissions for the 18 Stock Pro module keys.
- Warehouse assignment restricted to active SOPHAL warehouse UUIDs.
- Admin save route now accepts an existing Stock Pro Auth UUID, verifies that the Auth user already exists and has active SOPHAL membership, and links that UUID through a service-role-only Stock Pro RPC.
- No Auth account is created, deleted, or edited by the linking flow.
- `POST /api/stock/access/sso-ticket` issues a 60-second HS256 ticket, audience-bound to SOPHAL Stock Pro, with a random nonce, module permissions and assigned warehouse IDs.
- Service keys remain server-only.
- The route fails closed when shared secret or service credentials are missing.

## Engineering Supabase

Applied and verified on project ref `ceetfduiikmnbahpmxbp`:
- `public.engineering_stock_access`
- RLS enabled; access revoked from `anon` and `authenticated`; server service role required.

## Gestion Stock Pro Supabase

Applied to project ref `kguywkmfiddztkpotmbo`:
- Private table `private.engineering_sso_identities`: explicit mapping to pre-existing Auth user UUIDs, SOPHAL-only, unique Engineering and Stock Pro identities, no cascade deletion of Auth users.
- Private table `private.engineering_sso_used_nonces`: one-time ticket replay protection.
- Service-role-only RPCs:
  - `admin_set_engineering_sso_identity`
  - `resolve_engineering_sso_identity`
  - `consume_engineering_sso_nonce`
- Edge Function `engineering-sso-exchange`, active version 3, verifies HS256 signature, 60–90 second ticket expiry, SOPHAL audience/company, one-time nonce, active SOPHAL membership, and intersection of Engineering module/warehouse scope with Stock Pro permissions.
- The Edge Function creates no Auth user. It only requests a magic-link token for a verified existing Auth user, for exchange into a Stock Pro session.

No Stock Pro stock quantities, stock movements, reservations, or product records were modified.

## SSO activation — deployed components, configuration still required

SSO is **not yet live**. The deployed exchange is fail-closed until the shared secret is configured, an existing user is explicitly linked, and the Engineering client completes the token-hash verification flow.

Required server-only configuration:
- Engineering backend: `ENGINEERING_SSO_SHARED_SECRET` (random secret, at least 32 characters).
- Stock Pro Edge Function secret: the exact same `ENGINEERING_SSO_SHARED_SECRET`.
- Engineering backend also requires `ENGINEERING_DB_SERVICE_ROLE_KEY` and `STOCK_PRO_SERVICE_ROLE_KEY`.
- Engineering `SUPABASE_URL` must remain `https://ceetfduiikmnbahpmxbp.supabase.co`.

The shared secret must be generated privately and set directly in the Engineering deployment environment and Stock Pro Edge Function secrets. Do not paste it into chat or commit it.

Remaining before end-to-end activation:
1. Add/verify the admin UI control for entering an existing Stock Pro Auth UUID; the API rejects unknown users and non-SOPHAL users.
2. Configure the same shared secret in both server environments and the service credentials in the correct Engineering Vercel project.
3. Complete the Engineering client flow: request `/api/stock/access/sso-ticket`, POST the ticket to the Stock Pro Edge Function, then verify the returned `token_hash` using the Stock Pro Auth client and retain only the resulting Stock Pro session.
4. Test successful and denied flows, ticket replay/expiry, disabled mapping, cross-company identity, missing module permission and missing warehouse scope.
5. Keep all stock issue/receive mutations on existing audited atomic Stock Pro RPCs.

No Production deployment or PR merge was performed. The Stock Pro Edge Function itself is deployed and currently returns a configuration error until its shared secret is set.
