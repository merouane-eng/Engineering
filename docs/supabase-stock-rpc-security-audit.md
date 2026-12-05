# Supabase stock integration security audit

Audit date: 2026-12-02
Project: `kguywkmfiddztkpotmbo` (read-only inspection)

## Scope and safety

This audit used read-only PostgreSQL catalog queries and the Supabase Security Advisor. No SQL DDL, DML, policy, function, Auth setting, key, or production configuration was changed.

## Confirmed SECURITY DEFINER functions callable by authenticated

The Security Advisor reports 10 public-schema functions callable by the `authenticated` role while declared `SECURITY DEFINER`:

| Function | Arguments |
|---|---|
| `approve_inventory_count` | `p_company_id uuid, p_count_id uuid` |
| `create_company_for_platform_owner` | `p_name text, p_slug text` |
| `create_spare_part_issue_request` | `p_company_id uuid, p_request_number text, p_lines jsonb, p_requested_for text, p_department text, p_work_order_reference text, p_equipment_tag text, p_priority text, p_required_date date, p_justification text, p_site_id uuid, p_unit_id uuid, p_service_id uuid, p_department_id uuid, p_equipment_id uuid, p_requested_for_user_id uuid` |
| `list_company_users_with_names` | `p_company_id uuid` |
| `list_spare_part_requester_scopes` | `p_company_id uuid` |
| `list_spare_part_requesters` | `p_company_id uuid` |
| `owner_platform_metrics` | none |
| `process_spare_part_request` | `p_company_id uuid, p_request_id uuid, p_action text, p_rejection_reason text, p_issue_lines jsonb` |
| `save_warehouse_configuration` | `p_company_id uuid, p_warehouse_id uuid, p_service_ids uuid[], p_unit_ids uuid[], p_user_ids uuid[]` |
| `set_spare_part_physical_stock` | `p_company_id uuid, p_product_id uuid, p_warehouse_id uuid, p_location_id uuid, p_quantity numeric, p_note text` |

Catalog inspection confirmed `approve_inventory_count` is owned by `postgres`, has `prosecdef=true`, is executable by `authenticated`, and is not executable by `anon`. Its body checks `auth.uid()`, `private.has_module_permission(..., 'approve')`, and warehouse approval scope before posting stock adjustment movements. Those checks are useful but do not replace a complete review of every definer function and its helper functions, input validation, cross-tenant behavior, and execute grants.

**Do not blindly switch all ten functions to SECURITY INVOKER or revoke them.** Some may intentionally require privileged access. Review each definition, owner, grants, dependencies and intended caller, then make a per-function decision with regression tests.

## Anonymous-policy Advisor warning: needs reconciliation

The Security Advisor returned 63 `auth_allow_anonymous_sign_ins` findings on public tables. However, a direct `pg_policies` inspection of representative high-value tables (`companies`, `products`, `spare_part_requests`, `spare_part_reservations`, `stock_movements`, `stock_transfers`, `warehouses`) showed the inspected policies explicitly target `{authenticated}`, not `{public}` or `{anon}`.

Therefore this audit records the 63 Advisor warnings as **unresolved/requires reconciliation**, not as proof that anonymous users can read or write those tables. Next checks should inspect all policy roles, role membership/inheritance, grants, and the Advisor's exact lint logic. Do not remove or rewrite policies based on this warning alone.

## Other Security Advisor finding

- Leaked-password protection is disabled in Supabase Auth. Review and enable it through the Auth configuration after confirming the intended user sign-in policy and communicating any password-change impact. No Auth settings were changed.

## Integration gate

Before Engineering calls any stock RPC:
1. Establish a verified server-side Engineering-user ↔ Supabase Auth-user ↔ active company mapping.
2. Ensure requests carry the actual user's verified Supabase JWT; never substitute the publishable/anon key as user identity.
3. Verify every definer function's ownership, `EXECUTE` grants (including `PUBLIC`), tenant checks, module permissions, warehouse scope and helper-function security.
4. Resolve the Advisor/policy-role discrepancy with reproducible catalog queries.
5. Test cross-company denial, role denial, replay, concurrent calls, partial transfer receipt, negative stock prevention and movement/audit atomicity.

Until these gates pass, Engineering must not issue live stock mutations. This audit is evidence for review, not a security certification.
