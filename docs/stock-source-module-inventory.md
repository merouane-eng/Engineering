# Gestion Stock Pro — source module inventory

Source inspected: `aminegounani9-ai/gestion-stock-pro`, branch `main`, `src/App.tsx` and `README.md`.
Target: `merouane-eng/Engineering`, branch `feature/gestion-stock-integration`.

This inventory is derived from the source application's actual `Page` union, navigation array, lazy-loaded modules, and README. It is a porting checklist, not a claim that these modules already exist in Engineering.

## Source page identifiers (28)

| Source page | Functional area | Porting note |
|---|---|---|
| dashboard | Dashboard | KPIs, low-stock alerts, stock value and activity |
| projects | Projects | Project-level demand and allocation |
| requests | Spare-part requests | Request lifecycle and equipment/WO context |
| products | Products / articles | SKU, barcode, units, prices, thresholds |
| categories | Categories | Product classification |
| stock | Stock movements | Opening, inbound/outbound adjustments and ledger |
| warehouses | Warehouses | Company-scoped stock locations |
| suppliers | Suppliers | Supplier master data |
| customers | Customers | Customer master data |
| purchases | Purchases | Multi-line purchase orders and atomic receipt |
| sales | Sales | Invoices, discounts and atomic stock issue |
| transfers | Transfers | Multi-line inter-warehouse movements |
| inventory | Inventory | Count, variance and controlled adjustment |
| locations | Storage locations | Bin / shelf addressing |
| lots | Lots and expiry | Lot and expiry traceability |
| spareParts | Spare parts | Technical detail and equipment compatibility |
| returns | Returns | Customer and supplier returns |
| expenses | Expenses | Operating expenses and references |
| payments | Payments | Invoice/order settlement with remaining-balance checks |
| reports | Reports | Stock, sales, purchases, expenses, margin, debts and exports |
| users | Users | Invitations, roles, activation and revocation |
| settings | Settings | Legal/commercial profile, country and currency |
| organization | Organization | Companies, sites, units, services, departments and assignments |
| equipment | Equipment | Equipment registry and spare-part compatibility |
| warehouseMap | Warehouse map | Visual warehouse locations |
| mobileAssistant | Mobile Warehouse Assistant | QR/barcode camera scanning and mobile workflows |
| controlCenter | Control Center | Operational supervision |
| ownerCenter | Owner Control Center | Platform-owner administration |

## Additional source-level capabilities

- Authentication and workspace/company switching are implemented in the root application, not represented as a standalone Page enum value.
- Roles documented in the source README: Admin/Owner, Manager, Warehouse, Sales, Viewer and Staff.
- Languages: French, English and Arabic.
- Lazy-loaded source components: `StockOperations`, `MobileWarehouseAssistant`, `ProjectManagement`, `SpareParts`, `SparePartsDashboard`, `EquipmentManagement`, `OrganizationManagement`, `ImportExportCenter`, `UserManagement`, `ProfessionalModuleReport`, `WarehouseMap`, `ControlCenter`, `OwnerControlCenter`, and `StockAIAssistant`.
- README documents transactional purchase receipt, sales issue, transfers, inventory adjustments and returns; negative-stock prevention; append-only movement history; payment balance validation; and tenant isolation with PostgreSQL RLS.
- Scanner supports camera-based QR/barcode scanning where browser APIs are available, with keyboard/USB scanner search as fallback.
- Notifications and team presence are implemented in the root application using Supabase Realtime / presence.

## Porting acceptance checklist

- [ ] Preserve every Page identifier and all navigation/access rules.
- [ ] Port source screens and lazy-loaded business components, not only their labels/cards.
- [ ] Preserve FR/EN/AR and mobile layouts.
- [ ] Preserve company switching and tenant-scoped reads/writes.
- [ ] Preserve server-side role checks and PostgreSQL RLS; frontend hiding is not authorization.
- [ ] Port transactional RPCs for purchases, sales, transfers, inventory and returns with idempotency and concurrency tests.
- [ ] Port barcode/QR camera flow and keyboard/USB scanner fallback.
- [ ] Port import/export, print documents, notifications and presence.
- [ ] Map equipment and spare-part relations to Engineering machines/WO/PM without duplicating either system's source of truth.
- [ ] Verify migrations, RLS policies, edge functions, storage buckets and secrets before any schema/data changes.
- [ ] Run typecheck, production build, tenant-isolation tests and mobile regression tests.

## Integration boundary

Gestion Stock Pro remains the source of truth for articles, warehouses, quantities, reservations and stock movements. Engineering remains the source of truth for machines, work orders, failures and preventive maintenance. Cross-system stock issue/return operations must carry stable source references and be atomic/idempotent. Do not mirror stock balances into Engineering's local SQLite database.

## Explicit non-claims

The target branch currently contains an integration catalogue/preview. This inventory does not imply that the 28 source pages, their backend operations, SSO, or database migrations have been ported or activated.
