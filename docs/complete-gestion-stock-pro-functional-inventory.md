# Complete Gestion Stock Pro source inventory for Engineering integration

Audit date: 2026-12-02
Source: `aminegounani9-ai/gestion-stock-pro`, branch `main`
Target: `merouane-eng/Engineering`, branch `feature/gestion-stock-integration`

## Purpose and status

This is the consolidated implementation inventory for a complete port. It is based on the source application's page registry, component imports, Supabase call sites, source README, Edge Function folders and migration filenames. It is not a claim that these screens or workflows have already been ported into Engineering.

**Current target status:** Engineering has an integration catalogue/readiness page and architecture/security documentation. The actual Gestion Stock Pro screens, settings persistence, Supabase-backed workflows, SSO, and stock mutations have not yet been ported as a complete working application.

## 1. All 28 source page identifiers

| # | Page identifier | Source label / capability | Primary source component or area |
|---:|---|---|---|
| 1 | `dashboard` | Dashboard, KPIs, low-stock alerts | App.tsx |
| 2 | `projects` | Project management | ProjectManagement.tsx |
| 3 | `requests` | Spare-part requests | SpareParts.tsx / App.tsx |
| 4 | `products` | Products / articles | App.tsx |
| 5 | `categories` | Product categories | App.tsx |
| 6 | `stock` | Stock movements and balances | App.tsx / StockOperations.tsx |
| 7 | `warehouses` | Warehouses | App.tsx |
| 8 | `suppliers` | Suppliers | App.tsx |
| 9 | `customers` | Customers | App.tsx |
| 10 | `purchases` | Purchase orders and receipts | App.tsx |
| 11 | `sales` | Sales and invoices | App.tsx |
| 12 | `transfers` | Inter-warehouse transfers | StockOperations.tsx |
| 13 | `inventory` | Stock counts and adjustments | StockOperations.tsx |
| 14 | `locations` | Storage locations | StockOperations.tsx / WarehouseMap.tsx |
| 15 | `lots` | Lots and expiry tracking | StockOperations.tsx |
| 16 | `spareParts` | Spare parts, compatibility, reservations and issue | SpareParts.tsx |
| 17 | `returns` | Customer/supplier returns | StockOperations.tsx |
| 18 | `expenses` | Expenses | StockOperations.tsx |
| 19 | `payments` | Receipts and supplier payments | StockOperations.tsx |
| 20 | `reports` | Reports and exports | ProfessionalModuleReport.tsx / App.tsx |
| 21 | `users` | Team users, roles, invitations and permissions | UserManagement.tsx |
| 22 | `settings` | Company, branding and notification settings | App.tsx |
| 23 | `organization` | Organization hierarchy and assignments | OrganizationManagement.tsx |
| 24 | `equipment` | Equipment registry and compatible parts | EquipmentManagement.tsx |
| 25 | `warehouseMap` | Warehouse location map | WarehouseMap.tsx |
| 26 | `mobileAssistant` | Mobile warehouse assistant and scanning | MobileWarehouseAssistant.tsx |
| 27 | `controlCenter` | Operational control center | ControlCenter.tsx |
| 28 | `ownerCenter` | Platform owner control center | OwnerControlCenter.tsx |

## 2. All major source components and supporting libraries

| Source file | Responsibility |
|---|---|
| `src/App.tsx` | Application shell, navigation, auth session, company switching, module permissions, search, notifications, realtime presence, scanner, PWA and settings |
| `src/StockOperations.tsx` | Transfers, inventory counts, locations, lots, returns, expenses, payments and stock movement operations |
| `src/SpareParts.tsx` | Spare part catalogue, requests, issue, reservation, physical stock, serials, quotes, repair cycles and compatibility |
| `src/SparePartsDashboard.tsx` | Spare-parts KPIs and operational dashboard |
| `src/EquipmentManagement.tsx` | Equipment records, organizational links and compatible spare parts |
| `src/OrganizationManagement.tsx` | Sites, units, services, management structure and user scopes |
| `src/ProjectManagement.tsx` | Projects, responsibilities, tasks and activity |
| `src/ProjectManagementSuite.tsx` | Task comments, dependencies, assignees and project collaboration |
| `src/ProjectGantt.tsx` | Gantt visualization |
| `src/MobileWarehouseAssistant.tsx` | Mobile workflows, camera scanning and equipment/part lookup |
| `src/WarehouseMap.tsx` | Storage location map |
| `src/ImportExportCenter.tsx` | Spreadsheet import/export and opening stock |
| `src/ProfessionalModuleReport.tsx` | Professional module reports |
| `src/StockAIAssistant.tsx` | AI assistant interface |
| `src/ControlCenter.tsx` | Operational monitoring |
| `src/OwnerControlCenter.tsx` | Platform audit, security, errors, deployment metrics |
| `src/UserManagement.tsx` | User/team management and module permissions |
| `src/lib/assignmentScope.ts` | Resolve and enforce assigned organizational scope in the UI |
| `src/lib/professionalReport.ts` | PDF/report generation |
| `src/lib/platformTelemetry.ts` | Platform telemetry and failed-login/error reporting |
| `src/lib/supabase.ts` | Supabase client and shared domain types |
| `src/ModalPortal.tsx`, `src/ModuleErrorBoundary.tsx`, `src/AppErrorBoundary.tsx` | Modal and error-boundary infrastructure |

## 3. Settings and preferences that must be preserved

### Company identity and commercial/legal details
- Company/workspace name and multi-company switching.
- Legal name, tax number, phone, email, address, city, country.
- Currency code (source default is DZD).
- Company display name / white-label name.
- Logo upload (PNG/JPG/WebP, maximum 2 MB in the inspected UI).
- Primary, secondary and accent brand colors.
- Custom domain and its verification/status lifecycle.

### User experience
- Interface languages: French, English and Arabic, including RTL direction for Arabic.
- Notification sound on/off and test sound.
- Browser/system notifications and permission state.
- Background Web Push enable/disable and subscription state.
- PWA installation support.
- Scanner camera permission, QR/barcode handling and keyboard/USB scanner fallback.
- Search, module navigation, workspace selector and current-user context.

### Access and operational configuration
- Company roles and per-module permissions.
- Permission actions: `can_view`, `can_create`, `can_edit`, `can_delete`, `can_approve`, `can_issue`, `can_receive`, `can_transfer`, `can_inventory`.
- Organizational scopes: site, unit, service, department, warehouse and equipment.
- Warehouse-to-service, warehouse-to-unit and warehouse-to-user assignments.
- Product configuration: SKU, barcode, category, unit, purchase/sale prices, minimum/maximum stock, reorder quantity, lead time, weight, volume, lot/expiry tracking and serial-number tracking.
- Spare part technical identity, equipment compatibility, repair cycles, serial tracking, supplier quotations and reservation settings.
- Notifications, team presence, push subscriptions and company-specific branding.

The source has no evidence in the inspected settings UI of a separate generalized inventory-settings screen for arbitrary custom stock rules. Do not invent such settings; retain the concrete settings above and add new options only with explicit product requirements and schema support.

## 4. Database tables referenced by source components

The union of direct `.from(...)` references observed in the inspected source components is:

### Company, identity, permissions and organization
- `companies`
- `company_members`
- `user_module_permissions`
- `user_scope_assignments`
- `org_managements`
- `org_sites`
- `org_units`
- `org_services`
- `org_equipment`
- `warehouse_service_assignments`
- `warehouse_unit_assignments`
- `warehouse_user_access`
- `push_subscriptions`
- `notifications`

### Catalogue, warehouse and stock
- `products`
- `product_categories`
- `warehouses`
- `storage_locations`
- `stock_balances`
- `stock_movements`
- `stock_lots`
- `stock_transfers`
- `inventory_counts`
- `stock_returns`
- `payment_transactions`
- `expenses`

### Spare parts and equipment
- `spare_part_details`
- `spare_part_equipment_compatibility`
- `spare_part_reservations`
- `spare_part_requests`
- `spare_part_request_items`
- `stock_serial_numbers`
- `spare_part_supplier_quotes`
- `spare_part_repair_cycles`
- `spare_part_unit_assignments`

### Purchasing and sales
- `suppliers`
- `customers`
- `purchase_orders`
- `sales`
- `sale_items`

### Project management
- `projects`
- `project_team_members`
- `project_tasks`
- `project_activity`
- `project_task_comments`
- `project_task_dependencies`
- `project_task_assignees`

### Platform control and audit
- `platform_audit_logs`
- `platform_security_events`
- `platform_app_errors`
- `platform_deployments`

The `company-branding` storage bucket is also referenced for logo uploads. A table name or UI call site does not itself establish the complete schema, constraints, triggers or RLS policy.

## 5. RPC/database function names called from inspected source

The following RPC names were observed in the component call sites. Their exact SQL signatures, owners, grants, transaction behavior and RLS/helper dependencies must be verified against the source migrations and the connected database before reuse.

### Company, user and workspace
- `list_company_users_with_names`
- `start_demo_workspace`
- `create_company_for_platform_owner`
- `save_warehouse_configuration`

### Purchasing and sales
- `receive_purchase_order`
- `create_stock_sale`

### Spare parts
- `list_spare_part_requesters`
- `set_spare_part_physical_stock`
- `register_opening_stock`
- `issue_spare_part`
- `reserve_spare_part`
- `update_spare_part_reservation`
- `create_spare_part_issue_request`
- `process_spare_part_request`

### Stock operations
- `approve_stock_transfer`
- `dispatch_stock_transfer`
- `receive_stock_transfer`
- `approve_inventory_count`
- `register_stock_lot`
- `create_stock_transfer`
- `create_inventory_count_draft`
- `create_stock_return`

### Platform reporting
- `owner_platform_metrics`

## 6. Edge Functions in source repository

The source repository contains these function directories:
- `create-team-user`
- `update-team-user`
- `stock-ai-assistant`

The connected Supabase project may have additional deployed functions from other development stages. A source folder is not proof that the corresponding deployed function version matches it. Verify deployed code, environment variables, JWT verification and permissions before calling it from Engineering.

## 7. Source migration files found

The source repository currently contains these migration files:

- `20261117120000_invitation_only_user_management.sql`
- `20261117130000_stock_balance_and_negative_stock.sql`
- `20261117133000_atomic_purchase_sales.sql`
- `20261117150000_inventory_operations_modules.sql`
- `20261117151000_inventory_operation_indexes.sql`
- `20261117152000_tenant_integrity_policies.sql`
- `20261117160000_payment_transactions.sql`
- `20261117161000_payment_balance_guard.sql`
- `20261117162000_role_based_access.sql`
- `20261117163000_sales_role_stock_permissions.sql`
- `20261117164000_secure_company_user_listing.sql`
- `20261117165000_invitation_admin_delete.sql`
- `20261117170000_harden_membership_admin_and_payment_index.sql`
- `20261119170000_project_management_suite.sql`
- `20261119171000_project_task_tenant_integrity.sql`
- `20261119172000_project_management_scope_policies.sql`
- `20261119173000_project_change_requests.sql`
- `20261119174000_project_task_assignees.sql`
- `20261122100500_spare_part_approval_roles_and_notifications.sql`
- `20261122101500_revoke_direct_execution_for_spare_request_notification_trigger.sql`

These are source migration filenames, not an instruction to replay them against the connected project. The connected project previously reported migration-state problems; reconcile schema history and inspect every migration before any DDL.

## 8. Core invariants to preserve

1. Tenant isolation: every business record and every query/mutation must be company-scoped and RLS-enforced.
2. Role and module permissions are separate from organizational/warehouse scope; both must be checked.
3. Stock balance cannot become negative.
4. Purchase receipt, sale issue, transfer dispatch/receipt, inventory approval, return and spare-part issue/reservation must be atomic server-side transactions.
5. Stock movement history is auditable and must not be silently rewritten.
6. Payment amounts cannot exceed the outstanding document balance.
7. Transfers require source and destination warehouse authorization.
8. Equipment and spare-part links must retain stable equipment IDs/tags and compatibility data.
9. Requests and reservations must retain requester, approver, issue lines, warehouse and work-order/equipment references.
10. Import/export must validate rows, company ownership, duplicate identifiers and quantities before commit.
11. Search, barcode/QR scanner, mobile layout, notifications, realtime presence, language and RTL must work across supported screens.
12. AI answers must use live company-scoped records, identify limits in retrieved data and never invent stock quantities.

## 9. Engineering integration delivery sequence

| Phase | Deliverable | Acceptance gate |
|---|---|---|
| 0 | Source and schema parity | Every source page, component, setting, table, RPC, edge function and migration mapped |
| 1 | Secure identity bridge | Server-verified Engineering user ↔ Supabase Auth user ↔ company membership; short-lived one-time audience-bound SSO |
| 2 | Read-only foundation | Company-scoped products, categories, warehouses, balances, equipment and spare-part compatibility |
| 3 | Core catalogue | Products, categories, suppliers, customers, warehouses and storage locations |
| 4 | Stock operations | Movements, lots, transfers, inventory counts and returns with atomic RPC only |
| 5 | Commercial operations | Purchases, sales, expenses, payments and document printing |
| 6 | Maintenance link | Spare-part requests, approvals, reservations and issues linked to Engineering equipment, WO and PM |
| 7 | Administration | Users, roles, module permissions, organizational scopes, warehouse assignments and company switching |
| 8 | Advanced capabilities | Mobile assistant, QR/barcode scanning, map, import/export, reports, AI, notifications, presence and control centers |
| 9 | Settings and localization | Company/legal details, currency, branding/domain, notification preferences, FR/EN/AR and RTL |
| 10 | Release validation | CI, build, tenant isolation, permissions, concurrency, audit, persistence and deployment verification |

## 10. Explicit non-claims and blockers

- This inventory does not mean all 28 screens have been ported.
- No live stock mutation is enabled in Engineering by this document.
- Do not copy the source browser Supabase client/session into Engineering or treat a publishable key as user identity.
- Do not place Supabase service-role/secret keys in the browser.
- Do not replay migrations or alter Supabase data, RLS, functions, Auth settings or keys without a separate reviewed change plan and explicit approval.
- Engineering's existing SQLite file under serverless `/tmp` is not durable/shared storage and is not suitable as the stock system of record.
- Do not deploy to Production or merge the integration branch until the release gates pass.

## 11. Acceptance checklist

- [ ] All 28 page identifiers have a real destination screen.
- [ ] All lazy-loaded source components and CSS have been ported or intentionally replaced with equivalent behavior.
- [ ] All company, notification, branding and localization settings persist and reload.
- [ ] All role/module/action permissions and organizational scopes are enforced server-side.
- [ ] All required source tables and relationships have compatible target access.
- [ ] All 23 observed RPC call sites have reviewed contracts and tests.
- [ ] Edge Functions have verified deployed equivalents and secret configuration.
- [ ] Import/export, scanner, mobile, map, PDF reports and AI have parity tests.
- [ ] Engineering equipment, WO and PM integration is idempotent and auditable.
- [ ] CI and production-like build pass; preview deployment is verified on the final commit.
