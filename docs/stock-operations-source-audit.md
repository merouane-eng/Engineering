# Source audit: stock operations data dependencies

Date: 2026-12-02

## Scope and method

Read-only inspection of `aminegounani9-ai/gestion-stock-pro` on `main`:
- `src/StockOperations.tsx` (blob `a39c146f2079909acf03ca5ae0e7a2df9d69331a`)
- `src/App.tsx` (blob `454bbb2b70d24815ec32dd7a35489ba12d038b99`)
- `src/lib/supabase.ts` (blob `1449fad3dfd7af86adb6d7f8634b5eb74d22fe95`)

This is a source-code dependency inventory, not a migration or a claim that these operations are implemented in Engineering.

## StockOperations.tsx: directly referenced tables

The component directly queries these ten Supabase tables:

| Table | Observed purpose in component |
|---|---|
| `storage_locations` | Warehouse location hierarchy and active locations |
| `stock_lots` | Product lots, expiry dates, supplier and location links |
| `product_categories` | Category listing and maintenance |
| `stock_transfers` | Transfer headers, source/destination warehouses and status |
| `inventory_counts` | Inventory count headers and count lines |
| `stock_returns` | Customer/supplier returns |
| `payment_transactions` | Customer receipts and supplier payments |
| `expenses` | Expense records |
| `stock_balances` | Per-product/per-warehouse on-hand quantities |
| `stock_movements` | Dated movement history and reporting |

## StockOperations.tsx: RPC contracts observed by name

The component calls these database functions; their definitions, grants, transaction behavior and RLS interaction still need to be inspected before reuse:

- `approve_stock_transfer`
- `dispatch_stock_transfer`
- `receive_stock_transfer`
- `approve_inventory_count`
- `register_stock_lot`
- `create_stock_transfer`
- `create_inventory_count_draft`
- `create_stock_return`

Do not recreate these as client-side sequences. In particular, transfer dispatch/receipt and inventory approval must preserve the source database's atomicity, authorization and idempotency behavior.

## App.tsx: additional core dependencies

The main application directly references these additional tables (some overlap with the component above):

- `push_subscriptions`
- `company_members`
- `user_module_permissions`
- `org_sites`, `org_units`, `org_services`, `org_equipment`
- `user_scope_assignments`
- `spare_part_details`
- `purchase_orders`, `suppliers`, `products`
- `sales`, `sale_items`, `customers`
- `notifications`
- `companies`
- `project_team_members`, `projects`
- `warehouse_service_assignments`, `warehouse_unit_assignments`, `warehouse_user_access`

RPC names additionally observed in App.tsx:

- `list_company_users_with_names`
- `start_demo_workspace`
- `create_company_for_platform_owner`
- `receive_purchase_order`
- `create_stock_sale`
- `save_warehouse_configuration`

The names above were extracted from call sites only. Their SQL definitions and exact parameter/result schemas are not asserted here.

## Authentication and tenancy boundary

`src/lib/supabase.ts` creates a browser Supabase client using a publishable key and persistent Supabase Auth session. The source app's session is not interchangeable with Engineering's `engineering_token`. A publishable key is not a substitute for user identity or RLS authorization.

Before any live integration:
1. Map Engineering user to exactly one active Supabase Auth user and company membership on the server.
2. Exchange a short-lived, one-time, audience-bound SSO code server-to-server.
3. Forward the verified user's Supabase JWT (or use a dedicated, audited broker API); never use an anon/publishable key as the user's bearer identity.
4. Verify company membership, module permissions, warehouse assignments and organizational scope on every request.
5. Inspect SQL definitions/grants for every RPC listed above and add replay, cross-company, unauthorized-role and concurrent-request tests.

## Engineering integration status

No stock table writes, RPC calls, Supabase schema changes, credentials, or production resources were changed by this audit. The current Engineering integration catalogue remains a readiness shell. The next safe implementation step is to inspect the SQL definitions and policies for the source RPCs/tables, then establish a read-only, authenticated, company-scoped adapter before porting write workflows.
