# Gestion Stock Pro → Engineering: module parity and integration backlog

## Objective

Make Engineering the single entry point and host the complete Gestion Stock Pro experience. This document is an implementation inventory, not a claim that the listed workflows are already available in Engineering.

## Source applications

- Host: `merouane-eng/Engineering`, React 18 + Vite + Express.
- Stock source: `aminegounani9-ai/gestion-stock-pro`, React 19 + TypeScript + Vite + Supabase.
- Work branch: `feature/gestion-stock-integration`.
- Keep both default branches and both production deployments unchanged until review and acceptance.

## Complete stock module inventory to preserve

The stock source currently declares these application pages:

1. Dashboard and KPIs
2. Projects
3. Spare-part requests
4. Products / articles
5. Categories
6. Stock movements
7. Warehouses
8. Suppliers
9. Customers
10. Purchases and purchase orders / receipts
11. Sales and invoices
12. Transfers
13. Inventory / stock counts
14. Storage locations
15. Lots and expiry dates
16. Spare parts and equipment compatibility
17. Returns
18. Expenses
19. Payments
20. Reports and exports
21. Users and access management
22. Settings
23. Organization, sites, units, services, departments and assignments
24. Equipment registry and equipment-to-spare-part relations
25. Warehouse map
26. Mobile warehouse assistant (QR/barcode scanning)
27. Control center
28. Owner control center

Do not remove or silently replace any source module during migration. Retain French, English and Arabic language support, responsive/mobile warehouse workflows, print/export, QR/barcode flows, company switching, and existing tenant-scoped permissions.

## Required business operations

- Product lifecycle: create, read, update, archive/reactivate, category/unit assignment, SKU/barcode, min/max/reorder values, serial/lot tracking.
- Warehouse lifecycle: create/update, locations, balances, stock thresholds and assignments.
- Stock: opening balance, receipt, issue, adjustment, transfer, return, inventory count, reconciliation and full movement ledger.
- Procurement: supplier, purchase order, receiving, supplier invoice and payable tracking.
- Sales: customer, order, issue/delivery, invoice and payment tracking where enabled by source rules.
- Spare parts: machine compatibility, request, approval/rejection, reservation, partial preparation, partial issue, return and consumption history.
- Finance: expenses, payments and reports.
- Administration: users, company membership, role/module permissions, organizational scopes, settings and audit.
- Mobile: equipment/article QR and barcode scanning, camera permission handling, search fallback and warehouse actions.

## Engineering cross-links

- Engineering remains the source of truth for machines/equipment, failures, work orders (WO), preventive maintenance (PM), technicians and operating time.
- Gestion Stock Pro remains the source of truth for products, warehouses, quantities, reservations, receipts, issues, transfers and stock movements.
- Every stock request/issue created from Engineering must carry stable references to company, equipment UUID/tag, WO or PM ID, requesting user, unit/service/department and idempotency key.
- A WO/PM may reference multiple stock request lines; partial approval, reservation and issue must remain supported.
- A stock issue must create exactly one corresponding stock movement and immutable audit record in one database transaction. Retries must return the prior operation result, not deduct stock twice.
- Do not use equipment display names as foreign keys. Use a stable UUID/tag mapping and validate that the equipment belongs to the same company.

## Target navigation

Engineering should expose a single “Gestion de stock” top-level entry. Inside it, preserve the stock application's own module navigation and page-level permission checks. Deep links should support opening the stock request panel for a specific WO/PM/equipment context.

## Target identity and authorization

- Do not copy `engineering_token` into Supabase or share browser localStorage tokens between applications.
- Establish explicit server-side mapping: Engineering identity ↔ Supabase Auth user ↔ company membership.
- Use a short-lived, single-use, audience-bound SSO authorization code exchanged server-to-server. Never send passwords or service-role credentials to the browser.
- Enforce active company membership, user module permissions and organizational scopes on every API operation. Effective permissions are the intersection of Engineering and Stock permissions.
- Reject missing, inactive, ambiguous or cross-company identity mappings.
- Log actor, company, operation, source WO/PM, idempotency key and result without logging credentials or password hashes.

## Blocking engineering work before live operations

1. Replace Engineering's Vercel `/tmp/engineering-data.db` persistence with a durable shared database. The current sql.js file is ephemeral and not safe for multi-instance production.
2. Remove the insecure fallback session secret. Production must fail closed when a strong secret is not configured; use a managed secret store and persistent session revocation.
3. Replace Engineering's current anon-key-as-Bearer Supabase requests with authenticated user context and database-enforced authorization. Client-side role checks are not a security boundary.
4. Choose and implement one supported durable integration API / broker. Do not create live stock write routes against the current prototype session.
5. Resolve the existing Supabase migration failure and review the archived private table's RLS/policies before changing schema.
6. Add migrations only after reviewing the existing stock schema, tenant RLS and FK constraints. Never apply speculative DDL to production.
7. Add automated tests for tenant isolation, permissions, SSO replay/expiry/audience, concurrency, idempotency, partial fulfilment, inventory reconciliation and audit completeness.

## Delivery phases and acceptance gates

### Phase A — parity and safe shell
- Bring the full stock navigation and source modules into Engineering without losing source behavior.
- Keep existing stock data/auth isolated until a verified SSO exchange exists.
- Build/typecheck both apps and compare module inventory against the source.

### Phase B — identity and durable foundation
- Durable DB, managed secrets, revocation, identity mapping, company membership and scopes.
- No live stock writes until negative security tests pass.

### Phase C — read-only integration
- Equipment and spare-part lookups, warehouse availability, stock ledger and WO/PM context.
- Verify that every query is company-scoped and permission-scoped.

### Phase D — request and reservation workflows
- Create requests, approve/reject, reserve and partially prepare/fulfil.
- Verify transaction boundaries, notifications, audit and idempotency.

### Phase E — stock movements and full operations
- Receipts, issues, transfers, returns, inventory counts and reconciliation.
- Issue/return flows linked to WO and PM; verify no negative/duplicate stock.

### Phase F — release
- Mobile QR/barcode regression, responsive UI, exports/printing, multilingual regression, load/security tests, preview acceptance and explicit production approval.

## Current verified state

The existing Engineering “Gestion de stock” screen is an integration readiness shell with planned/blocked feature cards. It is not the full stock application and does not perform stock transactions. The stock source app has its own Supabase Auth and tenant/RLS model. The two apps are not yet connected through production SSO or a shared transactional API.

No production data, production schema, secrets, or Cloudflare Worker should be changed as part of this preparation.
