# Engineering stock integration — first read-only slice contract

Date: 2026-12-02  
Target branch: `feature/gestion-stock-integration`  
Source: `aminegounani9-ai/gestion-stock-pro` (`main`)

## Scope selected

The first real data slice should be **Products + Categories + Warehouses + stock balances**, read-only. It is deliberately narrower than the full stock port and must not expose create/update/delete or stock-changing operations.

This contract is derived from the source application's `src/App.tsx` workspace loading flow and `src/lib/supabase.ts` types. It is a porting specification, not a claim that Engineering is already connected to the source data.

## Source records and fields observed

### Products

The source `Product` type declares:

- `id`, `company_id`
- `sku`, `barcode`, `name`, `unit`
- `purchase_price`, `min_stock`
- optional `category_id`
- `is_active`, `created_at`

The source application scopes product reads by `company_id`. In scoped-user mode it first derives allowed product IDs from `spare_part_details` and filters those IDs; it does not treat a company-wide product query as sufficient authorization.

### Categories

Observed query: `product_categories`, selecting `id,name`, filtering by `company_id`, ordering by `name`, limit 200.

### Warehouses

Observed query selects `id,code,name,site_id,unit_id,service_id,equipment_id,is_active` from `warehouses`, filters by `company_id`, orders by `name`, limit 300.

The source then derives the user's assigned warehouse IDs and uses those IDs to scope stock reads.

### Stock balances

Observed query: `stock_balances`, selecting `product_id,warehouse_id,quantity_on_hand`, filtering by `company_id` and the allowed warehouse IDs, limit 1000.

### Related stock activity

The source dashboard reads `stock_movements` with joined `products(name,sku)` and `warehouses(name)`, scoped by `company_id` and allowed warehouse IDs, ordered newest first, limit 100. This belongs to a later read-only slice because movement visibility and joins need dedicated tests.

## Authorization requirements before implementation

1. Engineering's current `engineering_token` is an Engineering session token, **not** a Supabase Auth JWT. It must never be forwarded as a Supabase bearer token.
2. A server-side identity mapping must resolve the authenticated Engineering user to exactly one approved Stock Auth user and an explicitly selected company membership.
3. The server must obtain/verify the Stock Auth identity server-side and enforce `company_members`, `user_module_permissions`, and `user_scope_assignments` before returning any records.
4. Every query must constrain `company_id`; warehouse-scoped users must additionally be restricted to assigned warehouse IDs. Product visibility must preserve the source's product/equipment/service/unit scope logic.
5. Never trust a browser-supplied `company_id`, `user_id`, role, permission, or warehouse ID as authorization evidence.
6. Missing, ambiguous, expired, or revoked identity mappings must fail closed (401/403), not fall back to the Supabase anon key as a bearer identity.
7. The endpoint must be read-only for this slice and return no secrets, auth tokens, password hashes, or service-role credentials.

## Proposed API contract (not implemented yet)

- `GET /api/stock/readiness`: authenticated diagnostic only; reports whether identity mapping, company membership, permission resolution, and durable storage are configured. It must not reveal secret values.
- `GET /api/stock/products?search=&category_id=&warehouse_id=`: returns only products visible to the mapped user and selected company; optional filters are validated server-side.
- `GET /api/stock/categories`: returns categories for the mapped company, only if the user has `products` or `categories` view permission.
- `GET /api/stock/warehouses`: returns only warehouses in the user's assigned scope.
- `GET /api/stock/balances?warehouse_id=`: requires stock view permission and an allowed warehouse; returns quantity only, with product and warehouse identifiers needed by the UI.

All endpoints should return a stable envelope: `{ data, meta }`. For denied access use 403; for missing SSO configuration use 503 with a non-sensitive machine-readable reason. No fake/demo quantities are allowed.

## Explicitly blocked until approved and implemented

- No Supabase schema, data, migration, RLS, Auth, Edge Function, or key changes are included.
- No SSO mapping table or secret is created by this document.
- No stock write operation is enabled.
- No direct browser-to-Supabase access is added to Engineering.
- No Cloudflare Worker or Production deployment is changed.

## Acceptance tests required before enabling the slice

- User A cannot read Company B products, categories, warehouses, balances, or movements.
- A warehouse-scoped user cannot read another warehouse's balance, even by changing query parameters.
- A user without `products` / `stock` view permission receives 403.
- Expired, revoked, unknown, and ambiguous SSO mappings fail closed.
- Changing browser-supplied company/user/warehouse IDs cannot widen access.
- Product filters, search, category selection, empty state, loading state, and API errors are tested.
- The UI labels this slice read-only and exposes no write controls.
- Build and authorization tests pass before any preview is described as operational.

## Current status

**Specification complete; implementation not started.** The existing Engineering stock page is a functional catalogue/search/filter screen, not a live stock module. The current Engineering backend's Supabase helper uses the anon key as bearer identity and therefore is not an acceptable basis for tenant-scoped stock reads. A verified SSO exchange and server-side authorization boundary are prerequisites.
