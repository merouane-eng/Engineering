# SOPHAL Stock Pro access assignments — rollout status

## Engineering-side changes on `feature/gestion-stock-integration`

- Admin-only Engineering API under `/api/stock/access`.
- Per-user assignments keyed by the existing Engineering `effectif.id` and username.
- Fixed tenant allowlist: SOPHAL company UUID `496c6d2b-df22-4859-af96-48196b0a39c3`.
- Per-module action permissions for the 18 Stock Pro module keys.
- Warehouse assignment restricted to active SOPHAL warehouse UUIDs.
- Admin save route now accepts an existing Stock Pro Auth UUID, verifies that the Auth user already exists and has active SOPHAL membership, and links that UUID through a service-role-only Stock Pro RPC.
- No Auth account is created, deleted, or edited by the linking flow.
- `POST /api/stock/access/sso-ticket` issues a 60-second HS256 ticket, audience-bound to SOPHAL Stock Pro, with a random nonce, existing Stock Pro Auth UUID, module permissions and assigned warehouse IDs.
- `POST /api/stock/access/sso-ticket` keeps the signed bearer ticket server-to-server, calls the Stock Pro Edge Function, and returns only a one-time callback URL. The ticket is never exposed to the browser. The callback URL is accepted only from the server-side `STOCK_PRO_SSO_CALLBACK_URL` setting and must be HTTPS on a Vercel hostname.
- Opening the Gestion de stock module automatically starts SSO and embeds the full Stock Pro workspace inside the existing Engineering shell; the user stays in Engineering navigation and does not have to enter a second password. If SSO is not configured, the page keeps a retry control and fails closed. The one-time bearer ticket stays server-to-server; the short-lived verification hash is delivered in the iframe URL fragment and removed by the Stock Pro callback before session verification.
- Embedded Stock Pro grants only the existing Auth identity and the intersection of Engineering assignments with SOPHAL module and warehouse permissions. Camera access is explicitly requested for the embedded scanner.
- Engineering machine cards now offer `Demander une pièce`; the failure/WO form also offers `Demander une pièce dans Stock Pro`. Both launch the same embedded SSO workspace and pass the machine tag and (when present) WO reference as prefill context.
- Stock Pro callback resolves `engineering_equipment_tag` against exactly one active SOPHAL `org_equipment.equipment_tag` record after login. The match also requires `is_active=true`; the SOPHAL equipment register currently contains 72 active tagged records and no duplicate active tags. On a unique match it opens the existing spare-part request form with equipment, site/unit/service, and WO reference prefilled. It does not create equipment records or guess by machine name. If no unique exact tag match exists, it refuses to preselect and asks for the mapping to be corrected.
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
- Edge Function `engineering-sso-exchange`, active version 5, verifies HS256 signature, 60–90 second ticket expiry, SOPHAL audience/company, one-time nonce, exact existing Auth UUID mapping, active SOPHAL membership, and intersection of Engineering module/warehouse scope with Stock Pro permissions.
- The Edge Function creates no Auth user. It only requests a magic-link token for a verified existing Auth user, for exchange into a Stock Pro session.

No Stock Pro stock quantities, stock movements, reservations, or product records were modified.

## SSO activation — deployed components, configuration still required

SSO is **not yet live**. The server-to-server exchange and Stock Pro callback/session-verification flow are implemented and preview-built. Activation remains fail-closed until the shared secret, server-only credentials, callback URL, and explicit existing-user mappings are configured and verified.

Required server-only configuration:
- Engineering backend: `ENGINEERING_SSO_SHARED_SECRET` (random secret, at least 32 characters).
- Stock Pro Edge Function secret: the exact same `ENGINEERING_SSO_SHARED_SECRET`.
- Engineering backend also requires `ENGINEERING_DB_SERVICE_ROLE_KEY` and `STOCK_PRO_SERVICE_ROLE_KEY`.
- Engineering `SUPABASE_URL` must remain `https://ceetfduiikmnbahpmxbp.supabase.co`.

The shared secret must be generated privately and set directly in the Engineering deployment environment and Stock Pro Edge Function secrets. Do not paste it into chat or commit it.

Stock Pro callback preview branch: `feature/engineering-sophal-sso-callback`.
- Vercel preview branch alias: `https://gestion-stock-pro-git-feature-engineering-soph-dced17-amine-gnn.vercel.app` (latest callback preview build verified READY for commit `5d3ccb608d523fa87a3015b69abd3702495dd681` (deployment `dpl_C1BsZKnXCA9urg8V6SUxjeKiRaLh`)).
- Engineering server setting `STOCK_PRO_SSO_CALLBACK_URL` must point to the preview alias above for preview testing. It must not point to the Production domain until an explicitly approved Production rollout.
- Vercel Engineering connection is now available. The active integration preview project is `engineering-1rb3` (`prj_LvSBnsPokFRDtO3CmABK0Enamq1s`) in team `team_KmUtvI7OH07FXXZtaB9bsk1Z`. Preview-only variables `STOCK_PRO_SSO_CALLBACK_URL` and `SUPABASE_URL` have been added for branch `feature/gestion-stock-integration`. A fresh preview redeployment was started from commit `04af27bb119365bca5f07001efa11c4f64d4a2c9`; it must reach READY before testing. The server-only secrets `ENGINEERING_SSO_SHARED_SECRET`, `ENGINEERING_DB_SERVICE_ROLE_KEY`, and `STOCK_PRO_SERVICE_ROLE_KEY` are not yet configured; no values were exposed or created.

Remaining before end-to-end activation:
1. Connect the correct Engineering Vercel project/team; the current Vercel connection has no Engineering project.
2. Set `STOCK_PRO_SSO_CALLBACK_URL` to the validated Stock Pro preview branch alias.
3. Generate a fresh random `ENGINEERING_SSO_SHARED_SECRET` privately and set the exact same value in the Engineering backend and Stock Pro Edge Function secrets.
4. Configure the Engineering and Stock Pro service credentials as server-only environment variables in the correct Engineering deployment.
5. Ensure each Engineering username resolves to exactly one `effectif.id`, then link each existing Stock Pro Auth UUID to that matching Engineering user; then test successful login, disabled/unlinked users, replay/expiry, cross-company identity, missing module permission and missing warehouse scope.
6. Validate iframe navigation and camera scanning on desktop/mobile preview; some browsers may restrict camera or third-party storage in embedded contexts.
7. Verify exact Engineering machine-tag ↔ SOPHAL `org_equipment.equipment_tag` mappings; unmatched/duplicate tags are never guessed and leave the request unselected.
8. Keep all stock issue/receive mutations on existing audited atomic Stock Pro RPCs.
No Production deployment or PR merge was performed. The Stock Pro Edge Function is deployed at version 5. Its effective `can_issue` permission is now also intersected with the user's warehouse-level `can_issue` assignment; stock RPCs remain responsible for enforcing the selected warehouse.
