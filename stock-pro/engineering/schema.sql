create schema stock_pro;
create schema stock_pro_private;
revoke all on schema stock_pro, stock_pro_private from public, anon, authenticated;
create table stock_pro_private.authors (id uuid primary key);
alter table stock_pro_private.authors enable row level security;
set local search_path to stock_pro, stock_pro_private, extensions, pg_catalog;
create table stock_pro."companies" (
  "id" uuid default gen_random_uuid() not null,
  "name" text not null,
  "slug" text not null,
  "legal_name" text,
  "tax_number" text,
  "phone" text,
  "email" text,
  "address" text,
  "city" text,
  "country" text default 'Algeria'::text not null,
  "currency_code" text default 'DZD'::text not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "brand_display_name" text,
  "brand_logo_url" text,
  "brand_primary_color" text default '#315FAE'::text not null,
  "brand_secondary_color" text default '#1E3A5F'::text not null,
  "brand_accent_color" text default '#38A6A0'::text not null,
  "custom_domain" text,
  "custom_domain_status" text default 'not_configured'::text not null
);
alter table stock_pro."companies" enable row level security;
create table stock_pro."company_members" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "user_id" uuid not null,
  "role" text default 'staff'::text not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "created_by" uuid,
  "reports_to_user_id" uuid
);
alter table stock_pro."company_members" enable row level security;
create table stock_pro."customers" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "name" text not null,
  "phone" text,
  "email" text,
  "address" text,
  "tax_number" text,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "created_by" uuid
);
alter table stock_pro."customers" enable row level security;
create table stock_pro."expenses" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "expense_number" text not null,
  "category" text not null,
  "description" text not null,
  "amount" numeric not null,
  "expense_date" date default CURRENT_DATE not null,
  "payment_method" text,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."expenses" enable row level security;
create table stock_pro."inventory_count_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "count_id" uuid not null,
  "product_id" uuid not null,
  "expected_quantity" numeric not null,
  "counted_quantity" numeric not null,
  "difference" numeric not null
);
alter table stock_pro."inventory_count_items" enable row level security;
create table stock_pro."inventory_counts" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "count_number" text not null,
  "warehouse_id" uuid not null,
  "status" text default 'draft'::text not null,
  "count_date" timestamp with time zone default now() not null,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."inventory_counts" enable row level security;
create table stock_pro."notifications" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "recipient_user_id" uuid not null,
  "actor_user_id" uuid,
  "notification_type" text not null,
  "title" text not null,
  "message" text not null,
  "entity_type" text,
  "entity_id" uuid,
  "is_read" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "read_at" timestamp with time zone
);
alter table stock_pro."notifications" enable row level security;
create table stock_pro."org_departments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "site_id" uuid not null,
  "unit_id" uuid,
  "service_id" uuid,
  "code" text not null,
  "name" text not null,
  "description" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."org_departments" enable row level security;
create table stock_pro."org_equipment" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "site_id" uuid not null,
  "unit_id" uuid,
  "service_id" uuid,
  "department_id" uuid,
  "equipment_tag" text not null,
  "name" text not null,
  "manufacturer" text,
  "model" text,
  "serial_number" text,
  "location" text,
  "status" text default 'active'::text not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "is_active" boolean default true not null
);
alter table stock_pro."org_equipment" enable row level security;
create table stock_pro."org_managements" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "code" text not null,
  "name" text not null,
  "description" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."org_managements" enable row level security;
create table stock_pro."org_services" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "site_id" uuid,
  "unit_id" uuid,
  "code" text not null,
  "name" text not null,
  "description" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "management_id" uuid
);
alter table stock_pro."org_services" enable row level security;
create table stock_pro."org_sites" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "code" text not null,
  "name" text not null,
  "address" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "service_id" uuid,
  "management_id" uuid
);
alter table stock_pro."org_sites" enable row level security;
create table stock_pro."org_units" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "site_id" uuid not null,
  "code" text not null,
  "name" text not null,
  "description" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "service_id" uuid,
  "department_id" uuid
);
alter table stock_pro."org_units" enable row level security;
create table stock_pro."payment_transactions" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "transaction_type" text not null,
  "sale_id" uuid,
  "purchase_order_id" uuid,
  "amount" numeric(14,2) not null,
  "payment_method" text not null,
  "transaction_date" date default CURRENT_DATE not null,
  "reference" text,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."payment_transactions" enable row level security;
create table stock_pro."product_categories" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "name" text not null,
  "description" text,
  "parent_id" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."product_categories" enable row level security;
create table stock_pro."products" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "category_id" uuid,
  "sku" text not null,
  "barcode" text,
  "name" text not null,
  "description" text,
  "unit" text default 'piece'::text not null,
  "purchase_price" numeric(14,2) default 0 not null,
  "sale_price" numeric(14,2) default 0 not null,
  "min_stock" numeric(14,3) default 0 not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "max_stock" numeric default 0 not null,
  "reorder_quantity" numeric default 0 not null,
  "lead_time_days" integer default 0 not null,
  "track_lots" boolean default false not null,
  "track_serial_numbers" boolean default false not null,
  "weight" numeric default 0 not null,
  "volume" numeric default 0 not null
);
alter table stock_pro."products" enable row level security;
create table stock_pro."project_activity" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "task_id" uuid,
  "actor_user_id" uuid,
  "activity_type" text not null,
  "message" text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_activity" enable row level security;
create table stock_pro."project_change_requests" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "request_code" text not null,
  "title" text not null,
  "description" text,
  "justification" text,
  "impact_analysis" text,
  "priority" text default 'medium'::text not null,
  "status" text default 'pending'::text not null,
  "requested_by" uuid not null,
  "approved_by" uuid,
  "requested_at" timestamp with time zone default now() not null,
  "decision_at" timestamp with time zone,
  "implementation_notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_change_requests" enable row level security;
create table stock_pro."project_documents" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "document_type" text default 'general'::text not null,
  "external_url" text,
  "notes" text,
  "uploaded_by" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_documents" enable row level security;
create table stock_pro."project_issues" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "description" text,
  "severity" text default 'medium'::text not null,
  "status" text default 'open'::text not null,
  "assigned_to" uuid,
  "due_date" date,
  "resolution" text,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_issues" enable row level security;
create table stock_pro."project_meetings" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "meeting_at" timestamp with time zone not null,
  "location" text,
  "attendees" jsonb default '[]'::jsonb not null,
  "agenda" text,
  "minutes" text,
  "decisions" text,
  "action_items" text,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_meetings" enable row level security;
create table stock_pro."project_milestones" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "description" text,
  "due_date" date,
  "status" text default 'planned'::text not null,
  "progress" numeric(5,2) default 0 not null,
  "owner_user_id" uuid,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_milestones" enable row level security;
create table stock_pro."project_raci" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "task_id" uuid,
  "user_id" uuid not null,
  "responsibility" text not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_raci" enable row level security;
create table stock_pro."project_risks" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "description" text,
  "category" text default 'operational'::text not null,
  "probability" integer default 3 not null,
  "impact" integer default 3 not null,
  "mitigation_plan" text,
  "owner_user_id" uuid,
  "status" text default 'open'::text not null,
  "review_date" date,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_risks" enable row level security;
create table stock_pro."project_task_assignees" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "task_id" uuid not null,
  "user_id" uuid not null,
  "assignment_role" text default 'collaborator'::text not null,
  "assigned_by" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_task_assignees" enable row level security;
create table stock_pro."project_task_comments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "task_id" uuid not null,
  "user_id" uuid not null,
  "comment" text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_task_comments" enable row level security;
create table stock_pro."project_task_dependencies" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "task_id" uuid not null,
  "depends_on_task_id" uuid not null,
  "dependency_type" text default 'finish_to_start'::text not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_task_dependencies" enable row level security;
create table stock_pro."project_tasks" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "title" text not null,
  "description" text,
  "status" text default 'todo'::text not null,
  "priority" text default 'medium'::text not null,
  "assigned_to" uuid,
  "created_by" uuid not null,
  "start_date" date,
  "due_date" date,
  "completed_at" timestamp with time zone,
  "estimated_hours" numeric(10,2) default 0 not null,
  "actual_hours" numeric(10,2) default 0 not null,
  "progress" numeric(5,2) default 0 not null,
  "sort_order" integer default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "parent_task_id" uuid,
  "start_time" time without time zone default '08:00:00'::time without time zone not null,
  "end_time" time without time zone default '17:00:00'::time without time zone not null,
  "allocation_percent" numeric(5,2) default 100 not null
);
alter table stock_pro."project_tasks" enable row level security;
create table stock_pro."project_team_members" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_id" uuid not null,
  "user_id" uuid not null,
  "assignment_role" text not null,
  "assigned_by" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."project_team_members" enable row level security;
create table stock_pro."projects" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "project_code" text not null,
  "name" text not null,
  "project_type" text default 'internal'::text not null,
  "status" text default 'planned'::text not null,
  "priority" text default 'medium'::text not null,
  "description" text,
  "objectives" text,
  "scope" text,
  "sponsor" text,
  "client_name" text,
  "site" text,
  "department" text,
  "project_manager_id" uuid,
  "responsible_user_id" uuid,
  "created_by" uuid not null,
  "start_date" date,
  "target_end_date" date,
  "actual_end_date" date,
  "budget" numeric(14,2) default 0 not null,
  "actual_cost" numeric(14,2) default 0 not null,
  "progress" numeric(5,2) default 0 not null,
  "risk_level" text default 'medium'::text not null,
  "success_criteria" text,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "start_time" time without time zone,
  "target_end_time" time without time zone,
  "actual_started_at" timestamp with time zone,
  "actual_completed_at" timestamp with time zone,
  "site_id" uuid,
  "service_id" uuid,
  "department_id" uuid,
  "unit_id" uuid,
  "equipment_id" uuid,
  "unit_location" text,
  "management_id" uuid
);
alter table stock_pro."projects" enable row level security;
create table stock_pro."purchase_order_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "purchase_order_id" uuid not null,
  "product_id" uuid not null,
  "quantity" numeric(14,3) not null,
  "received_quantity" numeric(14,3) default 0 not null,
  "unit_cost" numeric(14,2) not null
);
alter table stock_pro."purchase_order_items" enable row level security;
create table stock_pro."purchase_orders" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "supplier_id" uuid,
  "order_number" text not null,
  "status" text default 'draft'::text not null,
  "order_date" date default CURRENT_DATE not null,
  "expected_date" date,
  "subtotal" numeric(14,2) default 0 not null,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "warehouse_id" uuid
);
alter table stock_pro."purchase_orders" enable row level security;
create table stock_pro."push_subscriptions" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "user_id" uuid not null,
  "endpoint" text not null,
  "p256dh" text not null,
  "auth" text not null,
  "user_agent" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."push_subscriptions" enable row level security;
create table stock_pro."sale_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "sale_id" uuid not null,
  "product_id" uuid not null,
  "quantity" numeric(14,3) not null,
  "unit_price" numeric(14,2) not null,
  "discount" numeric(14,2) default 0 not null,
  "line_total" numeric(14,2) not null
);
alter table stock_pro."sale_items" enable row level security;
create table stock_pro."sales" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "customer_id" uuid,
  "invoice_number" text not null,
  "status" text default 'draft'::text not null,
  "sale_date" timestamp with time zone default now() not null,
  "subtotal" numeric(14,2) default 0 not null,
  "discount" numeric(14,2) default 0 not null,
  "total" numeric(14,2) default 0 not null,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."sales" enable row level security;
create table stock_pro."spare_part_details" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "part_number" text,
  "manufacturer" text,
  "manufacturer_reference" text,
  "part_type" text default 'consumable'::text not null,
  "equipment_family" text,
  "equipment_model" text,
  "equipment_tag" text,
  "criticality" text default 'medium'::text not null,
  "condition_class" text,
  "shelf_life_months" integer,
  "storage_conditions" text,
  "shelf_code" text,
  "alternative_part_number" text,
  "drawing_reference" text,
  "technical_specifications" text,
  "safety_stock" numeric default 0 not null,
  "preferred_supplier_id" uuid,
  "last_purchase_date" date,
  "last_purchase_cost" numeric,
  "is_repairable" boolean default false not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "abc_class" text default 'C'::text not null,
  "xyz_class" text,
  "reorder_point" numeric default 0 not null,
  "max_stock" numeric,
  "reorder_quantity" numeric,
  "lead_time_days" integer,
  "purchase_pack_quantity" numeric,
  "unit_of_measure" text,
  "weight" numeric,
  "dimensions" text,
  "material" text,
  "voltage" text,
  "power_rating" text,
  "pressure_rating" text,
  "connection_type" text,
  "operating_temperature" text,
  "standard_reference" text,
  "warranty_months" integer,
  "country_of_origin" text,
  "customs_code" text,
  "storage_temperature" text,
  "humidity_range" text,
  "shelf_life_control" boolean default false not null,
  "last_counted_at" timestamp with time zone,
  "notes" text,
  "site_id" uuid,
  "unit_id" uuid,
  "service_id" uuid,
  "department_id" uuid,
  "equipment_id" uuid,
  "storage_location_id" uuid,
  "warehouse_id" uuid
);
alter table stock_pro."spare_part_details" enable row level security;
create table stock_pro."spare_part_equipment_compatibility" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid,
  "equipment_tag" text not null,
  "equipment_name" text,
  "equipment_family" text,
  "equipment_model" text,
  "manufacturer" text,
  "quantity_per_equipment" numeric default 1 not null,
  "is_critical" boolean default false not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "part_designation" text,
  "part_reference" text,
  "oem_reference" text,
  "equipment_id" uuid,
  "unit_id" uuid,
  "unit_of_measure" text
);
alter table stock_pro."spare_part_equipment_compatibility" enable row level security;
create table stock_pro."spare_part_repair_cycles" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "serial_or_asset_number" text,
  "equipment_tag" text,
  "sent_to_repair_at" date default CURRENT_DATE not null,
  "repair_vendor" text,
  "fault_description" text,
  "repair_cost" numeric default 0 not null,
  "currency" text default 'DZD'::text not null,
  "expected_return_date" date,
  "returned_at" date,
  "status" text default 'sent'::text not null,
  "repair_result" text,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."spare_part_repair_cycles" enable row level security;
create table stock_pro."spare_part_request_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "request_id" uuid not null,
  "product_id" uuid not null,
  "warehouse_id" uuid,
  "requested_quantity" numeric not null,
  "approved_quantity" numeric default 0 not null,
  "issued_quantity" numeric default 0 not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."spare_part_request_items" enable row level security;
create table stock_pro."spare_part_requests" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "request_number" text not null,
  "requested_by" uuid not null,
  "requested_for" text,
  "department" text,
  "work_order_reference" text,
  "equipment_tag" text,
  "priority" text default 'normal'::text not null,
  "required_date" date,
  "status" text default 'submitted'::text not null,
  "justification" text,
  "reviewer_id" uuid,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" text,
  "prepared_by" uuid,
  "prepared_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "site_id" uuid,
  "unit_id" uuid,
  "service_id" uuid,
  "department_id" uuid,
  "equipment_id" uuid,
  "issued_by" uuid,
  "issued_at" timestamp with time zone,
  "requested_for_user_id" uuid
);
alter table stock_pro."spare_part_requests" enable row level security;
create table stock_pro."spare_part_reservations" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "warehouse_id" uuid not null,
  "quantity" numeric not null,
  "reservation_number" text not null,
  "requested_for" text,
  "work_order_reference" text,
  "required_date" date,
  "status" text default 'reserved'::text not null,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."spare_part_reservations" enable row level security;
create table stock_pro."spare_part_supplier_quotes" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "supplier_id" uuid not null,
  "supplier_part_number" text,
  "unit_price" numeric not null,
  "currency" text default 'DZD'::text not null,
  "minimum_order_quantity" numeric default 1 not null,
  "lead_time_days" integer,
  "last_quoted_at" date default CURRENT_DATE not null,
  "is_preferred" boolean default false not null,
  "warranty_months" integer,
  "notes" text,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."spare_part_supplier_quotes" enable row level security;
create table stock_pro."spare_part_unit_assignments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "unit_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."spare_part_unit_assignments" enable row level security;
create table stock_pro."stock_lots" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "warehouse_id" uuid not null,
  "location_id" uuid,
  "lot_number" text not null,
  "manufacture_date" date,
  "expiry_date" date,
  "received_quantity" numeric not null,
  "quantity_on_hand" numeric not null,
  "unit_cost" numeric default 0 not null,
  "supplier_id" uuid,
  "status" text default 'available'::text not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."stock_lots" enable row level security;
create table stock_pro."stock_movements" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "warehouse_id" uuid not null,
  "movement_type" text not null,
  "quantity" numeric(14,3) not null,
  "unit_cost" numeric(14,2),
  "reference_type" text,
  "reference_id" uuid,
  "note" text,
  "created_by" uuid,
  "occurred_at" timestamp with time zone default now() not null,
  "created_at" timestamp with time zone default now() not null,
  "location_id" uuid,
  "lot_id" uuid
);
alter table stock_pro."stock_movements" enable row level security;
create table stock_pro."stock_return_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "return_id" uuid not null,
  "product_id" uuid not null,
  "quantity" numeric not null,
  "unit_price" numeric default 0 not null
);
alter table stock_pro."stock_return_items" enable row level security;
create table stock_pro."stock_returns" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "return_number" text not null,
  "return_type" text not null,
  "warehouse_id" uuid not null,
  "customer_id" uuid,
  "supplier_id" uuid,
  "status" text default 'completed'::text not null,
  "return_date" timestamp with time zone default now() not null,
  "reason" text,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."stock_returns" enable row level security;
create table stock_pro."stock_serial_numbers" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "product_id" uuid not null,
  "warehouse_id" uuid not null,
  "location_id" uuid,
  "lot_id" uuid,
  "serial_number" text not null,
  "status" text default 'in_stock'::text not null,
  "received_at" timestamp with time zone default now() not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."stock_serial_numbers" enable row level security;
create table stock_pro."stock_transfer_items" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "transfer_id" uuid not null,
  "product_id" uuid not null,
  "quantity" numeric not null,
  "unit_cost" numeric default 0 not null,
  "received_quantity" numeric default 0 not null
);
alter table stock_pro."stock_transfer_items" enable row level security;
create table stock_pro."stock_transfers" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "transfer_number" text not null,
  "source_warehouse_id" uuid not null,
  "destination_warehouse_id" uuid not null,
  "status" text default 'draft'::text not null,
  "transfer_date" timestamp with time zone default now() not null,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "dispatched_by" uuid,
  "dispatched_at" timestamp with time zone,
  "received_by" uuid,
  "received_at" timestamp with time zone
);
alter table stock_pro."stock_transfers" enable row level security;
create table stock_pro."storage_locations" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "warehouse_id" uuid not null,
  "parent_id" uuid,
  "code" text not null,
  "name" text not null,
  "location_type" text default 'bin'::text not null,
  "capacity" numeric,
  "capacity_unit" text,
  "notes" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "floorplan_x" numeric(5,2),
  "floorplan_y" numeric(5,2),
  "floorplan_width" numeric(5,2),
  "floorplan_height" numeric(5,2),
  "floorplan_rotation" numeric(5,2) default 0 not null
);
alter table stock_pro."storage_locations" enable row level security;
create table stock_pro."suppliers" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "name" text not null,
  "contact_name" text,
  "phone" text,
  "email" text,
  "address" text,
  "tax_number" text,
  "notes" text,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."suppliers" enable row level security;
create table stock_pro."user_invitations" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "email" text not null,
  "role" text not null,
  "invited_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "expires_at" timestamp with time zone default now() + '7 days'::interval not null,
  "accepted_at" timestamp with time zone
);
alter table stock_pro."user_invitations" enable row level security;
create table stock_pro."user_module_permissions" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "user_id" uuid not null,
  "module_key" text not null,
  "can_view" boolean default false not null,
  "can_create" boolean default false not null,
  "can_edit" boolean default false not null,
  "can_delete" boolean default false not null,
  "can_approve" boolean default false not null,
  "can_issue" boolean default false not null,
  "can_receive" boolean default false not null,
  "can_transfer" boolean default false not null,
  "can_inventory" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table stock_pro."user_module_permissions" enable row level security;
create table stock_pro."user_scope_assignments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "user_id" uuid not null,
  "job_title" text,
  "scope_type" text not null,
  "scope_id" uuid not null,
  "can_view" boolean default true not null,
  "can_create" boolean default false not null,
  "can_edit" boolean default false not null,
  "can_delete" boolean default false not null,
  "can_approve" boolean default false not null,
  "can_issue" boolean default false not null,
  "can_receive" boolean default false not null,
  "can_transfer" boolean default false not null,
  "can_inventory" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "projects_can_view" boolean,
  "projects_can_create" boolean,
  "projects_can_edit" boolean,
  "projects_can_delete" boolean,
  "projects_can_approve" boolean
);
alter table stock_pro."user_scope_assignments" enable row level security;
create table stock_pro."warehouse_service_assignments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "warehouse_id" uuid not null,
  "service_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."warehouse_service_assignments" enable row level security;
create table stock_pro."warehouse_unit_assignments" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "warehouse_id" uuid not null,
  "unit_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);
alter table stock_pro."warehouse_unit_assignments" enable row level security;
create table stock_pro."warehouse_user_access" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "warehouse_id" uuid not null,
  "user_id" uuid not null,
  "can_view" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "can_issue" boolean default false not null
);
alter table stock_pro."warehouse_user_access" enable row level security;
create table stock_pro."warehouses" (
  "id" uuid default gen_random_uuid() not null,
  "company_id" uuid not null,
  "code" text not null,
  "name" text not null,
  "address" text,
  "is_default" boolean default false not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "site_id" uuid,
  "unit_id" uuid,
  "service_id" uuid,
  "department_id" uuid,
  "equipment_id" uuid
);
alter table stock_pro."warehouses" enable row level security;
alter table stock_pro."companies" add constraint "companies_brand_accent_color_format" CHECK (brand_accent_color ~ '^#[0-9A-Fa-f]{6}$'::text) NOT VALID;
alter table stock_pro."companies" add constraint "companies_brand_primary_color_format" CHECK (brand_primary_color ~ '^#[0-9A-Fa-f]{6}$'::text) NOT VALID;
alter table stock_pro."companies" add constraint "companies_brand_secondary_color_format" CHECK (brand_secondary_color ~ '^#[0-9A-Fa-f]{6}$'::text) NOT VALID;
alter table stock_pro."companies" add constraint "companies_currency_code_check" CHECK (currency_code ~ '^[A-Z]{3}$'::text);
alter table stock_pro."companies" add constraint "companies_custom_domain_status_check" CHECK (custom_domain_status = ANY (ARRAY['not_configured'::text, 'pending'::text, 'verified'::text])) NOT VALID;
alter table stock_pro."companies" add constraint "companies_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 150);
alter table stock_pro."companies" add constraint "companies_pkey" PRIMARY KEY (id);
alter table stock_pro."companies" add constraint "companies_slug_check" CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'::text);
alter table stock_pro."companies" add constraint "companies_slug_key" UNIQUE (slug);
alter table stock_pro."company_members" add constraint "company_members_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."company_members" add constraint "company_members_company_id_user_id_key" UNIQUE (company_id, user_id);
alter table stock_pro."company_members" add constraint "company_members_pkey" PRIMARY KEY (id);
alter table stock_pro."company_members" add constraint "company_members_role_check" CHECK (role = ANY (ARRAY['owner'::text, 'admin'::text, 'director'::text, 'manager'::text, 'supervisor'::text, 'shift_leader'::text, 'project_responsible'::text, 'warehouse'::text, 'sales'::text, 'viewer'::text, 'staff'::text, 'technician'::text]));
alter table stock_pro."customers" add constraint "customers_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."customers" add constraint "customers_pkey" PRIMARY KEY (id);
alter table stock_pro."expenses" add constraint "expenses_amount_check" CHECK (amount > 0::numeric);
alter table stock_pro."expenses" add constraint "expenses_company_id_expense_number_key" UNIQUE (company_id, expense_number);
alter table stock_pro."expenses" add constraint "expenses_pkey" PRIMARY KEY (id);
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_counted_quantity_check" CHECK (counted_quantity >= 0::numeric);
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_pkey" PRIMARY KEY (id);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_company_id_count_number_key" UNIQUE (company_id, count_number);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_pkey" PRIMARY KEY (id);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'posted'::text, 'cancelled'::text]));
alter table stock_pro."notifications" add constraint "notifications_pkey" PRIMARY KEY (id);
alter table stock_pro."org_departments" add constraint "org_departments_code_check" CHECK (length(TRIM(BOTH FROM code)) >= 1 AND length(TRIM(BOTH FROM code)) <= 30);
alter table stock_pro."org_departments" add constraint "org_departments_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_departments" add constraint "org_departments_company_id_site_id_code_key" UNIQUE (company_id, site_id, code);
alter table stock_pro."org_departments" add constraint "org_departments_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);
alter table stock_pro."org_departments" add constraint "org_departments_pkey" PRIMARY KEY (id);
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_equipment_tag_key" UNIQUE (company_id, equipment_tag);
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_equipment" add constraint "org_equipment_equipment_tag_check" CHECK (length(TRIM(BOTH FROM equipment_tag)) >= 1 AND length(TRIM(BOTH FROM equipment_tag)) <= 60);
alter table stock_pro."org_equipment" add constraint "org_equipment_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 160);
alter table stock_pro."org_equipment" add constraint "org_equipment_pkey" PRIMARY KEY (id);
alter table stock_pro."org_equipment" add constraint "org_equipment_status_check" CHECK (status = ANY (ARRAY['active'::text, 'inactive'::text, 'standby'::text, 'under_maintenance'::text, 'out_of_service'::text, 'retired'::text]));
alter table stock_pro."org_managements" add constraint "org_managements_company_id_code_key" UNIQUE (company_id, code);
alter table stock_pro."org_managements" add constraint "org_managements_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_managements" add constraint "org_managements_pkey" PRIMARY KEY (id);
alter table stock_pro."org_services" add constraint "org_services_code_check" CHECK (length(TRIM(BOTH FROM code)) >= 1 AND length(TRIM(BOTH FROM code)) <= 30);
alter table stock_pro."org_services" add constraint "org_services_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_services" add constraint "org_services_company_id_site_id_code_key" UNIQUE (company_id, site_id, code);
alter table stock_pro."org_services" add constraint "org_services_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);
alter table stock_pro."org_services" add constraint "org_services_pkey" PRIMARY KEY (id);
alter table stock_pro."org_sites" add constraint "org_sites_code_check" CHECK (length(TRIM(BOTH FROM code)) >= 1 AND length(TRIM(BOTH FROM code)) <= 30);
alter table stock_pro."org_sites" add constraint "org_sites_company_id_code_key" UNIQUE (company_id, code);
alter table stock_pro."org_sites" add constraint "org_sites_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_sites" add constraint "org_sites_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);
alter table stock_pro."org_sites" add constraint "org_sites_pkey" PRIMARY KEY (id);
alter table stock_pro."org_units" add constraint "org_units_code_check" CHECK (length(TRIM(BOTH FROM code)) >= 1 AND length(TRIM(BOTH FROM code)) <= 30);
alter table stock_pro."org_units" add constraint "org_units_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."org_units" add constraint "org_units_company_id_site_id_code_key" UNIQUE (company_id, site_id, code);
alter table stock_pro."org_units" add constraint "org_units_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);
alter table stock_pro."org_units" add constraint "org_units_pkey" PRIMARY KEY (id);
alter table stock_pro."payment_transactions" add constraint "payment_transaction_link_check" CHECK (transaction_type = 'customer_receipt'::text AND sale_id IS NOT NULL AND purchase_order_id IS NULL OR transaction_type = 'supplier_payment'::text AND purchase_order_id IS NOT NULL AND sale_id IS NULL);
alter table stock_pro."payment_transactions" add constraint "payment_transactions_amount_check" CHECK (amount > 0::numeric);
alter table stock_pro."payment_transactions" add constraint "payment_transactions_payment_method_check" CHECK (payment_method = ANY (ARRAY['cash'::text, 'bank_transfer'::text, 'card'::text, 'cheque'::text, 'other'::text]));
alter table stock_pro."payment_transactions" add constraint "payment_transactions_pkey" PRIMARY KEY (id);
alter table stock_pro."payment_transactions" add constraint "payment_transactions_transaction_type_check" CHECK (transaction_type = ANY (ARRAY['customer_receipt'::text, 'supplier_payment'::text]));
alter table stock_pro."product_categories" add constraint "product_categories_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."product_categories" add constraint "product_categories_company_id_name_key" UNIQUE (company_id, name);
alter table stock_pro."product_categories" add constraint "product_categories_pkey" PRIMARY KEY (id);
alter table stock_pro."products" add constraint "products_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."products" add constraint "products_company_id_sku_key" UNIQUE (company_id, sku);
alter table stock_pro."products" add constraint "products_lead_time_days_check" CHECK (lead_time_days >= 0);
alter table stock_pro."products" add constraint "products_max_stock_check" CHECK (max_stock >= 0::numeric);
alter table stock_pro."products" add constraint "products_min_stock_check" CHECK (min_stock >= 0::numeric);
alter table stock_pro."products" add constraint "products_pkey" PRIMARY KEY (id);
alter table stock_pro."products" add constraint "products_purchase_price_check" CHECK (purchase_price >= 0::numeric);
alter table stock_pro."products" add constraint "products_reorder_quantity_check" CHECK (reorder_quantity >= 0::numeric);
alter table stock_pro."products" add constraint "products_sale_price_check" CHECK (sale_price >= 0::numeric);
alter table stock_pro."products" add constraint "products_volume_check" CHECK (volume >= 0::numeric);
alter table stock_pro."products" add constraint "products_weight_check" CHECK (weight >= 0::numeric);
alter table stock_pro."project_activity" add constraint "project_activity_pkey" PRIMARY KEY (id);
alter table stock_pro."project_change_requests" add constraint "project_change_requests_company_id_request_code_key" UNIQUE (company_id, request_code);
alter table stock_pro."project_change_requests" add constraint "project_change_requests_pkey" PRIMARY KEY (id);
alter table stock_pro."project_change_requests" add constraint "project_change_requests_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]));
alter table stock_pro."project_change_requests" add constraint "project_change_requests_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'under_review'::text, 'approved'::text, 'rejected'::text, 'implemented'::text]));
alter table stock_pro."project_change_requests" add constraint "project_change_requests_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_documents" add constraint "project_documents_pkey" PRIMARY KEY (id);
alter table stock_pro."project_documents" add constraint "project_documents_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_issues" add constraint "project_issues_pkey" PRIMARY KEY (id);
alter table stock_pro."project_issues" add constraint "project_issues_severity_check" CHECK (severity = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]));
alter table stock_pro."project_issues" add constraint "project_issues_status_check" CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text, 'closed'::text]));
alter table stock_pro."project_issues" add constraint "project_issues_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_meetings" add constraint "project_meetings_pkey" PRIMARY KEY (id);
alter table stock_pro."project_meetings" add constraint "project_meetings_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_milestones" add constraint "project_milestones_pkey" PRIMARY KEY (id);
alter table stock_pro."project_milestones" add constraint "project_milestones_progress_check" CHECK (progress >= 0::numeric AND progress <= 100::numeric);
alter table stock_pro."project_milestones" add constraint "project_milestones_status_check" CHECK (status = ANY (ARRAY['planned'::text, 'in_progress'::text, 'completed'::text, 'at_risk'::text]));
alter table stock_pro."project_milestones" add constraint "project_milestones_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_raci" add constraint "project_raci_pkey" PRIMARY KEY (id);
alter table stock_pro."project_raci" add constraint "project_raci_responsibility_check" CHECK (responsibility = ANY (ARRAY['responsible'::text, 'accountable'::text, 'consulted'::text, 'informed'::text]));
alter table stock_pro."project_risks" add constraint "project_risks_impact_check" CHECK (impact >= 1 AND impact <= 5);
alter table stock_pro."project_risks" add constraint "project_risks_pkey" PRIMARY KEY (id);
alter table stock_pro."project_risks" add constraint "project_risks_probability_check" CHECK (probability >= 1 AND probability <= 5);
alter table stock_pro."project_risks" add constraint "project_risks_status_check" CHECK (status = ANY (ARRAY['open'::text, 'mitigating'::text, 'accepted'::text, 'closed'::text]));
alter table stock_pro."project_risks" add constraint "project_risks_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_assignment_role_check" CHECK (assignment_role = ANY (ARRAY['collaborator'::text, 'technical_lead'::text, 'reviewer'::text, 'observer'::text]));
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_pkey" PRIMARY KEY (id);
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_task_id_user_id_key" UNIQUE (task_id, user_id);
alter table stock_pro."project_task_comments" add constraint "project_task_comments_comment_check" CHECK (length(TRIM(BOTH FROM comment)) >= 1 AND length(TRIM(BOTH FROM comment)) <= 5000);
alter table stock_pro."project_task_comments" add constraint "project_task_comments_pkey" PRIMARY KEY (id);
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_check" CHECK (task_id <> depends_on_task_id);
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_dependency_type_check" CHECK (dependency_type = ANY (ARRAY['finish_to_start'::text, 'start_to_start'::text, 'finish_to_finish'::text, 'start_to_finish'::text]));
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_pkey" PRIMARY KEY (id);
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_task_id_depends_on_task_id_key" UNIQUE (task_id, depends_on_task_id);
alter table stock_pro."project_tasks" add constraint "project_tasks_actual_hours_check" CHECK (actual_hours >= 0::numeric);
alter table stock_pro."project_tasks" add constraint "project_tasks_allocation_percent_check" CHECK (allocation_percent >= 0::numeric AND allocation_percent <= 100::numeric);
alter table stock_pro."project_tasks" add constraint "project_tasks_company_project_id_uniq" UNIQUE (company_id, project_id, id);
alter table stock_pro."project_tasks" add constraint "project_tasks_estimated_hours_check" CHECK (estimated_hours >= 0::numeric);
alter table stock_pro."project_tasks" add constraint "project_tasks_pkey" PRIMARY KEY (id);
alter table stock_pro."project_tasks" add constraint "project_tasks_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]));
alter table stock_pro."project_tasks" add constraint "project_tasks_progress_check" CHECK (progress >= 0::numeric AND progress <= 100::numeric);
alter table stock_pro."project_tasks" add constraint "project_tasks_status_check" CHECK (status = ANY (ARRAY['todo'::text, 'in_progress'::text, 'blocked'::text, 'review'::text, 'done'::text, 'cancelled'::text]));
alter table stock_pro."project_tasks" add constraint "project_tasks_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 180);
alter table stock_pro."project_team_members" add constraint "project_team_members_assignment_role_check" CHECK (assignment_role = ANY (ARRAY['team_member'::text, 'project_manager'::text, 'responsible'::text, 'observer'::text]));
alter table stock_pro."project_team_members" add constraint "project_team_members_company_id_project_id_user_id_assignme_key" UNIQUE (company_id, project_id, user_id, assignment_role);
alter table stock_pro."project_team_members" add constraint "project_team_members_pkey" PRIMARY KEY (id);
alter table stock_pro."projects" add constraint "projects_actual_cost_check" CHECK (actual_cost >= 0::numeric);
alter table stock_pro."projects" add constraint "projects_budget_check" CHECK (budget >= 0::numeric);
alter table stock_pro."projects" add constraint "projects_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."projects" add constraint "projects_company_id_project_code_key" UNIQUE (company_id, project_code);
alter table stock_pro."projects" add constraint "projects_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 3 AND length(TRIM(BOTH FROM name)) <= 180);
alter table stock_pro."projects" add constraint "projects_pkey" PRIMARY KEY (id);
alter table stock_pro."projects" add constraint "projects_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]));
alter table stock_pro."projects" add constraint "projects_progress_check" CHECK (progress >= 0::numeric AND progress <= 100::numeric);
alter table stock_pro."projects" add constraint "projects_risk_level_check" CHECK (risk_level = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text]));
alter table stock_pro."projects" add constraint "projects_status_check" CHECK (status = ANY (ARRAY['planned'::text, 'in_progress'::text, 'on_hold'::text, 'completed'::text, 'cancelled'::text]));
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_check" CHECK (received_quantity >= 0::numeric AND received_quantity <= quantity);
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_pkey" PRIMARY KEY (id);
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_unit_cost_check" CHECK (unit_cost >= 0::numeric);
alter table stock_pro."purchase_orders" add constraint "purchase_orders_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."purchase_orders" add constraint "purchase_orders_company_id_order_number_key" UNIQUE (company_id, order_number);
alter table stock_pro."purchase_orders" add constraint "purchase_orders_pkey" PRIMARY KEY (id);
alter table stock_pro."purchase_orders" add constraint "purchase_orders_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'ordered'::text, 'partially_received'::text, 'received'::text, 'cancelled'::text]));
alter table stock_pro."purchase_orders" add constraint "purchase_orders_subtotal_check" CHECK (subtotal >= 0::numeric);
alter table stock_pro."push_subscriptions" add constraint "push_subscriptions_pkey" PRIMARY KEY (id);
alter table stock_pro."sale_items" add constraint "sale_items_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."sale_items" add constraint "sale_items_discount_check" CHECK (discount >= 0::numeric);
alter table stock_pro."sale_items" add constraint "sale_items_line_total_check" CHECK (line_total >= 0::numeric);
alter table stock_pro."sale_items" add constraint "sale_items_pkey" PRIMARY KEY (id);
alter table stock_pro."sale_items" add constraint "sale_items_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."sale_items" add constraint "sale_items_unit_price_check" CHECK (unit_price >= 0::numeric);
alter table stock_pro."sales" add constraint "sales_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."sales" add constraint "sales_company_id_invoice_number_key" UNIQUE (company_id, invoice_number);
alter table stock_pro."sales" add constraint "sales_discount_check" CHECK (discount >= 0::numeric);
alter table stock_pro."sales" add constraint "sales_pkey" PRIMARY KEY (id);
alter table stock_pro."sales" add constraint "sales_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'confirmed'::text, 'partially_paid'::text, 'paid'::text, 'cancelled'::text, 'returned'::text]));
alter table stock_pro."sales" add constraint "sales_subtotal_check" CHECK (subtotal >= 0::numeric);
alter table stock_pro."sales" add constraint "sales_total_check" CHECK (total >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_abc_class_check" CHECK (abc_class = ANY (ARRAY['A'::text, 'B'::text, 'C'::text]));
alter table stock_pro."spare_part_details" add constraint "spare_part_details_company_id_product_id_key" UNIQUE (company_id, product_id);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_criticality_check" CHECK (criticality = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]));
alter table stock_pro."spare_part_details" add constraint "spare_part_details_last_purchase_cost_check" CHECK (last_purchase_cost IS NULL OR last_purchase_cost >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_lead_time_days_check" CHECK (lead_time_days IS NULL OR lead_time_days >= 0);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_max_stock_check" CHECK (max_stock IS NULL OR max_stock >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_purchase_pack_quantity_check" CHECK (purchase_pack_quantity IS NULL OR purchase_pack_quantity > 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_reorder_point_check" CHECK (reorder_point >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_reorder_quantity_check" CHECK (reorder_quantity IS NULL OR reorder_quantity >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_safety_stock_check" CHECK (safety_stock >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_shelf_life_months_check" CHECK (shelf_life_months IS NULL OR shelf_life_months >= 0);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_warranty_months_check" CHECK (warranty_months IS NULL OR warranty_months >= 0);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_weight_check" CHECK (weight IS NULL OR weight >= 0::numeric);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_xyz_class_check" CHECK (xyz_class = ANY (ARRAY['X'::text, 'Y'::text, 'Z'::text]));
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_compatibility_requires_designation" CHECK (product_id IS NOT NULL OR NULLIF(btrim(part_designation), ''::text) IS NOT NULL);
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_quantity_per_equipment_check" CHECK (quantity_per_equipment > 0::numeric);
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_repair_cost_check" CHECK (repair_cost >= 0::numeric);
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_status_check" CHECK (status = ANY (ARRAY['sent'::text, 'in_repair'::text, 'returned'::text, 'scrapped'::text]));
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_approved_quantity_check" CHECK (approved_quantity >= 0::numeric);
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_check" CHECK (issued_quantity <= approved_quantity);
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_issued_quantity_check" CHECK (issued_quantity >= 0::numeric);
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_requested_quantity_check" CHECK (requested_quantity > 0::numeric);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_company_id_request_number_key" UNIQUE (company_id, request_number);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text]));
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_status_check" CHECK (status = ANY (ARRAY['submitted'::text, 'approved'::text, 'rejected'::text, 'preparing'::text, 'partially_issued'::text, 'fulfilled'::text, 'cancelled'::text]));
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_status_check" CHECK (status = ANY (ARRAY['reserved'::text, 'issued'::text, 'cancelled'::text]));
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_lead_time_days_check" CHECK (lead_time_days IS NULL OR lead_time_days >= 0);
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_minimum_order_quantity_check" CHECK (minimum_order_quantity > 0::numeric);
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_pkey" PRIMARY KEY (id);
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_unit_price_check" CHECK (unit_price >= 0::numeric);
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_warranty_months_check" CHECK (warranty_months IS NULL OR warranty_months >= 0);
alter table stock_pro."spare_part_unit_assignments" add constraint "spare_part_unit_assignments_company_product_unit_key" UNIQUE (company_id, product_id, unit_id);
alter table stock_pro."spare_part_unit_assignments" add constraint "spare_part_unit_assignments_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_lots" add constraint "stock_lots_company_id_product_id_warehouse_id_lot_number_key" UNIQUE (company_id, product_id, warehouse_id, lot_number);
alter table stock_pro."stock_lots" add constraint "stock_lots_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_lots" add constraint "stock_lots_quantity_on_hand_check" CHECK (quantity_on_hand >= 0::numeric);
alter table stock_pro."stock_lots" add constraint "stock_lots_received_quantity_check" CHECK (received_quantity > 0::numeric);
alter table stock_pro."stock_lots" add constraint "stock_lots_status_check" CHECK (status = ANY (ARRAY['available'::text, 'quarantine'::text, 'blocked'::text, 'expired'::text, 'depleted'::text]));
alter table stock_pro."stock_lots" add constraint "stock_lots_unit_cost_check" CHECK (unit_cost >= 0::numeric);
alter table stock_pro."stock_movements" add constraint "stock_movements_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."stock_movements" add constraint "stock_movements_movement_type_check" CHECK (movement_type = ANY (ARRAY['opening'::text, 'purchase'::text, 'sale'::text, 'return_in'::text, 'return_out'::text, 'transfer_in'::text, 'transfer_out'::text, 'adjustment_in'::text, 'adjustment_out'::text]));
alter table stock_pro."stock_movements" add constraint "stock_movements_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_movements" add constraint "stock_movements_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."stock_movements" add constraint "stock_movements_unit_cost_check" CHECK (unit_cost IS NULL OR unit_cost >= 0::numeric);
alter table stock_pro."stock_return_items" add constraint "stock_return_items_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_return_items" add constraint "stock_return_items_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."stock_return_items" add constraint "stock_return_items_unit_price_check" CHECK (unit_price >= 0::numeric);
alter table stock_pro."stock_returns" add constraint "stock_returns_check" CHECK (return_type = 'customer'::text AND supplier_id IS NULL OR return_type = 'supplier'::text AND customer_id IS NULL);
alter table stock_pro."stock_returns" add constraint "stock_returns_company_id_return_number_key" UNIQUE (company_id, return_number);
alter table stock_pro."stock_returns" add constraint "stock_returns_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_returns" add constraint "stock_returns_return_type_check" CHECK (return_type = ANY (ARRAY['customer'::text, 'supplier'::text]));
alter table stock_pro."stock_returns" add constraint "stock_returns_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'completed'::text, 'cancelled'::text]));
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_company_id_product_id_serial_number_key" UNIQUE (company_id, product_id, serial_number);
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_status_check" CHECK (status = ANY (ARRAY['in_stock'::text, 'reserved'::text, 'sold'::text, 'returned'::text, 'quarantine'::text, 'scrapped'::text]));
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_quantity_check" CHECK (quantity > 0::numeric);
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_received_quantity_check" CHECK (received_quantity >= 0::numeric);
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_unit_cost_check" CHECK (unit_cost >= 0::numeric);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_check" CHECK (source_warehouse_id <> destination_warehouse_id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_company_id_transfer_number_key" UNIQUE (company_id, transfer_number);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_pkey" PRIMARY KEY (id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'approved'::text, 'in_transit'::text, 'partially_received'::text, 'completed'::text, 'cancelled'::text]));
alter table stock_pro."storage_locations" add constraint "storage_locations_capacity_check" CHECK (capacity IS NULL OR capacity >= 0::numeric);
alter table stock_pro."storage_locations" add constraint "storage_locations_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."storage_locations" add constraint "storage_locations_company_id_warehouse_id_code_key" UNIQUE (company_id, warehouse_id, code);
alter table stock_pro."storage_locations" add constraint "storage_locations_floorplan_height_range" CHECK (floorplan_height IS NULL OR floorplan_height >= 5::numeric AND floorplan_height <= 40::numeric) NOT VALID;
alter table stock_pro."storage_locations" add constraint "storage_locations_floorplan_rotation_range" CHECK (floorplan_rotation >= 0::numeric AND floorplan_rotation < 360::numeric) NOT VALID;
alter table stock_pro."storage_locations" add constraint "storage_locations_floorplan_width_range" CHECK (floorplan_width IS NULL OR floorplan_width >= 6::numeric AND floorplan_width <= 60::numeric) NOT VALID;
alter table stock_pro."storage_locations" add constraint "storage_locations_floorplan_x_range" CHECK (floorplan_x IS NULL OR floorplan_x >= 0::numeric AND floorplan_x <= 100::numeric) NOT VALID;
alter table stock_pro."storage_locations" add constraint "storage_locations_floorplan_y_range" CHECK (floorplan_y IS NULL OR floorplan_y >= 0::numeric AND floorplan_y <= 100::numeric) NOT VALID;
alter table stock_pro."storage_locations" add constraint "storage_locations_location_type_check" CHECK (location_type = ANY (ARRAY['zone'::text, 'aisle'::text, 'rack'::text, 'shelf'::text, 'bin'::text, 'receiving'::text, 'shipping'::text, 'quarantine'::text, 'returns'::text]));
alter table stock_pro."storage_locations" add constraint "storage_locations_pkey" PRIMARY KEY (id);
alter table stock_pro."suppliers" add constraint "suppliers_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."suppliers" add constraint "suppliers_pkey" PRIMARY KEY (id);
alter table stock_pro."user_invitations" add constraint "user_invitations_company_id_email_key" UNIQUE (company_id, email);
alter table stock_pro."user_invitations" add constraint "user_invitations_pkey" PRIMARY KEY (id);
alter table stock_pro."user_invitations" add constraint "user_invitations_role_check" CHECK (role = ANY (ARRAY['admin'::text, 'director'::text, 'manager'::text, 'supervisor'::text, 'shift_leader'::text, 'project_responsible'::text, 'warehouse'::text, 'technician'::text, 'sales'::text, 'viewer'::text, 'staff'::text]));
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_company_id_user_id_module_key_key" UNIQUE (company_id, user_id, module_key);
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_module_key_check" CHECK (module_key = ANY (ARRAY['dashboard'::text, 'spareParts'::text, 'equipment'::text, 'requests'::text, 'stock'::text, 'warehouses'::text, 'locations'::text, 'transfers'::text, 'inventory'::text, 'reports'::text, 'organization'::text, 'users'::text, 'settings'::text, 'products'::text, 'categories'::text, 'suppliers'::text, 'customers'::text, 'purchases'::text, 'sales'::text, 'returns'::text, 'expenses'::text, 'payments'::text, 'lots'::text, 'projects'::text]));
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_pkey" PRIMARY KEY (id);
alter table stock_pro."user_scope_assignments" add constraint "user_scope_actions_require_view" CHECK (can_view OR NOT (can_create OR can_edit OR can_delete OR can_approve OR can_issue OR can_receive OR can_transfer OR can_inventory));
alter table stock_pro."user_scope_assignments" add constraint "user_scope_assignments_company_id_user_id_scope_type_scope__key" UNIQUE (company_id, user_id, scope_type, scope_id);
alter table stock_pro."user_scope_assignments" add constraint "user_scope_assignments_pkey" PRIMARY KEY (id);
alter table stock_pro."user_scope_assignments" add constraint "user_scope_assignments_scope_type_check" CHECK (scope_type = ANY (ARRAY['management'::text, 'site'::text, 'unit'::text, 'service'::text, 'warehouse'::text, 'equipment'::text]));
alter table stock_pro."warehouse_service_assignments" add constraint "warehouse_service_assignments_company_id_warehouse_id_servi_key" UNIQUE (company_id, warehouse_id, service_id);
alter table stock_pro."warehouse_service_assignments" add constraint "warehouse_service_assignments_pkey" PRIMARY KEY (id);
alter table stock_pro."warehouse_unit_assignments" add constraint "warehouse_unit_assignments_company_id_warehouse_id_unit_id_key" UNIQUE (company_id, warehouse_id, unit_id);
alter table stock_pro."warehouse_unit_assignments" add constraint "warehouse_unit_assignments_pkey" PRIMARY KEY (id);
alter table stock_pro."warehouse_user_access" add constraint "warehouse_user_access_company_id_warehouse_id_user_id_key" UNIQUE (company_id, warehouse_id, user_id);
alter table stock_pro."warehouse_user_access" add constraint "warehouse_user_access_pkey" PRIMARY KEY (id);
alter table stock_pro."warehouses" add constraint "warehouses_company_id_code_key" UNIQUE (company_id, code);
alter table stock_pro."warehouses" add constraint "warehouses_company_id_id_key" UNIQUE (company_id, id);
alter table stock_pro."warehouses" add constraint "warehouses_pkey" PRIMARY KEY (id);
CREATE INDEX companies_created_by_idx ON stock_pro.companies USING btree (created_by);
CREATE UNIQUE INDEX companies_custom_domain_unique ON stock_pro.companies USING btree (lower(custom_domain)) WHERE ((custom_domain IS NOT NULL) AND (btrim(custom_domain) <> ''::text));
CREATE INDEX company_members_auth_lookup ON stock_pro.company_members USING btree (company_id, user_id, is_active, role);
CREATE INDEX company_members_created_by_idx ON stock_pro.company_members USING btree (created_by);
CREATE INDEX company_members_reports_to_idx ON stock_pro.company_members USING btree (company_id, reports_to_user_id);
CREATE INDEX company_members_reports_to_user_id_idx ON stock_pro.company_members USING btree (reports_to_user_id) WHERE (reports_to_user_id IS NOT NULL);
CREATE INDEX company_members_user_idx ON stock_pro.company_members USING btree (user_id, is_active);
CREATE INDEX expenses_company_date_idx ON stock_pro.expenses USING btree (company_id, expense_date DESC);
CREATE INDEX expenses_created_by_idx ON stock_pro.expenses USING btree (created_by);
CREATE INDEX idx_inventory_count_items_company_count ON stock_pro.inventory_count_items USING btree (company_id, count_id);
CREATE INDEX inventory_count_items_company_idx ON stock_pro.inventory_count_items USING btree (company_id);
CREATE INDEX inventory_count_items_company_product_fk_idx ON stock_pro.inventory_count_items USING btree (company_id, product_id);
CREATE INDEX inventory_count_items_count_idx ON stock_pro.inventory_count_items USING btree (count_id);
CREATE INDEX inventory_count_items_product_idx ON stock_pro.inventory_count_items USING btree (product_id);
CREATE INDEX inventory_counts_company_date_idx ON stock_pro.inventory_counts USING btree (company_id, count_date DESC);
CREATE INDEX inventory_counts_created_by_idx ON stock_pro.inventory_counts USING btree (created_by);
CREATE INDEX inventory_counts_warehouse_idx ON stock_pro.inventory_counts USING btree (warehouse_id);
CREATE INDEX idx_notifications_actor_user_id ON stock_pro.notifications USING btree (actor_user_id);
CREATE INDEX idx_notifications_company_id ON stock_pro.notifications USING btree (company_id);
CREATE INDEX notifications_recipient_unread_idx ON stock_pro.notifications USING btree (recipient_user_id, is_read, created_at DESC);
CREATE INDEX org_departments_company_active_name_idx ON stock_pro.org_departments USING btree (company_id, is_active, name);
CREATE INDEX org_departments_company_service_fk_idx ON stock_pro.org_departments USING btree (company_id, service_id);
CREATE INDEX org_departments_company_unit_fk_idx ON stock_pro.org_departments USING btree (company_id, unit_id);
CREATE INDEX org_departments_scope_idx ON stock_pro.org_departments USING btree (company_id, site_id, unit_id, service_id);
CREATE INDEX org_equipment_company_active_idx ON stock_pro.org_equipment USING btree (company_id, is_active);
CREATE INDEX org_equipment_company_department_fk_idx ON stock_pro.org_equipment USING btree (company_id, department_id);
CREATE INDEX org_equipment_company_service_fk_idx ON stock_pro.org_equipment USING btree (company_id, service_id);
CREATE INDEX org_equipment_company_status_name_idx ON stock_pro.org_equipment USING btree (company_id, status, name);
CREATE INDEX org_equipment_company_unit_fk_idx ON stock_pro.org_equipment USING btree (company_id, unit_id);
CREATE INDEX org_equipment_scope_idx ON stock_pro.org_equipment USING btree (company_id, site_id, unit_id, service_id);
CREATE INDEX org_services_company_active_name_idx ON stock_pro.org_services USING btree (company_id, is_active, name);
CREATE INDEX org_services_company_unit_fk_idx ON stock_pro.org_services USING btree (company_id, unit_id);
CREATE INDEX org_services_management_idx ON stock_pro.org_services USING btree (company_id, management_id);
CREATE INDEX org_services_parent_site_lookup ON stock_pro.org_services USING btree (company_id, site_id);
CREATE INDEX org_services_site_unit_idx ON stock_pro.org_services USING btree (company_id, site_id, unit_id);
CREATE INDEX org_sites_company_active_name_idx ON stock_pro.org_sites USING btree (company_id, is_active, name);
CREATE INDEX org_sites_management_lookup ON stock_pro.org_sites USING btree (company_id, management_id);
CREATE INDEX org_sites_service_idx ON stock_pro.org_sites USING btree (company_id, service_id);
CREATE INDEX org_units_company_active_name_idx ON stock_pro.org_units USING btree (company_id, is_active, name);
CREATE INDEX org_units_company_department_idx ON stock_pro.org_units USING btree (company_id, department_id);
CREATE INDEX org_units_company_service_idx ON stock_pro.org_units USING btree (company_id, service_id);
CREATE INDEX org_units_site_idx ON stock_pro.org_units USING btree (company_id, site_id);
CREATE INDEX payment_transactions_company_date_idx ON stock_pro.payment_transactions USING btree (company_id, transaction_date DESC);
CREATE INDEX payment_transactions_created_by_idx ON stock_pro.payment_transactions USING btree (created_by);
CREATE INDEX payment_transactions_purchase_idx ON stock_pro.payment_transactions USING btree (purchase_order_id) WHERE (purchase_order_id IS NOT NULL);
CREATE INDEX payment_transactions_sale_idx ON stock_pro.payment_transactions USING btree (sale_id) WHERE (sale_id IS NOT NULL);
CREATE INDEX product_categories_parent_idx ON stock_pro.product_categories USING btree (company_id, parent_id);
CREATE INDEX products_category_idx ON stock_pro.products USING btree (company_id, category_id);
CREATE INDEX products_company_barcode_idx ON stock_pro.products USING btree (company_id, barcode) WHERE (barcode IS NOT NULL);
CREATE INDEX products_company_name_idx ON stock_pro.products USING btree (company_id, name);
CREATE INDEX project_activity_actor_user_id_idx ON stock_pro.project_activity USING btree (actor_user_id);
CREATE INDEX project_activity_company_id_idx ON stock_pro.project_activity USING btree (company_id);
CREATE INDEX project_activity_company_project_fk_idx ON stock_pro.project_activity USING btree (company_id, project_id);
CREATE INDEX project_activity_project_created_idx ON stock_pro.project_activity USING btree (project_id, created_at DESC);
CREATE INDEX project_activity_task_id_idx ON stock_pro.project_activity USING btree (task_id);
CREATE INDEX project_change_requests_company_project_status_idx ON stock_pro.project_change_requests USING btree (company_id, project_id, status);
CREATE INDEX project_documents_company_project_idx ON stock_pro.project_documents USING btree (company_id, project_id);
CREATE INDEX project_issues_company_project_status_idx ON stock_pro.project_issues USING btree (company_id, project_id, status);
CREATE INDEX project_meetings_company_project_date_idx ON stock_pro.project_meetings USING btree (company_id, project_id, meeting_at);
CREATE INDEX project_milestones_company_project_due_idx ON stock_pro.project_milestones USING btree (company_id, project_id, due_date);
CREATE INDEX project_raci_company_project_idx ON stock_pro.project_raci USING btree (company_id, project_id);
CREATE INDEX project_risks_company_project_status_idx ON stock_pro.project_risks USING btree (company_id, project_id, status);
CREATE INDEX project_task_assignees_company_project_task_idx ON stock_pro.project_task_assignees USING btree (company_id, project_id, task_id);
CREATE INDEX project_task_comments_task_date_idx ON stock_pro.project_task_comments USING btree (task_id, created_at);
CREATE INDEX project_task_dependencies_task_idx ON stock_pro.project_task_dependencies USING btree (task_id);
CREATE INDEX project_tasks_assignee_due_idx ON stock_pro.project_tasks USING btree (assigned_to, due_date);
CREATE INDEX project_tasks_company_due_idx ON stock_pro.project_tasks USING btree (company_id, due_date);
CREATE INDEX project_tasks_company_project_fk_idx ON stock_pro.project_tasks USING btree (company_id, project_id);
CREATE INDEX project_tasks_created_by_idx ON stock_pro.project_tasks USING btree (created_by);
CREATE INDEX project_tasks_parent_schedule_idx ON stock_pro.project_tasks USING btree (company_id, project_id, parent_task_id, start_date, due_date);
CREATE INDEX project_tasks_parent_task_idx ON stock_pro.project_tasks USING btree (parent_task_id);
CREATE INDEX project_tasks_project_status_idx ON stock_pro.project_tasks USING btree (project_id, status);
CREATE INDEX project_team_members_assigned_by_idx ON stock_pro.project_team_members USING btree (assigned_by);
CREATE INDEX project_team_members_project_id_idx ON stock_pro.project_team_members USING btree (project_id);
CREATE INDEX project_team_members_user_id_idx ON stock_pro.project_team_members USING btree (user_id);
CREATE INDEX project_team_members_user_lookup ON stock_pro.project_team_members USING btree (company_id, user_id, project_id);
CREATE INDEX projects_company_department_scope_idx ON stock_pro.projects USING btree (company_id, department_id);
CREATE INDEX projects_company_equipment_scope_idx ON stock_pro.projects USING btree (company_id, equipment_id);
CREATE INDEX projects_company_management_idx ON stock_pro.projects USING btree (company_id, management_id);
CREATE INDEX projects_company_manager_lookup ON stock_pro.projects USING btree (company_id, project_manager_id);
CREATE INDEX projects_company_service_scope_idx ON stock_pro.projects USING btree (company_id, service_id);
CREATE INDEX projects_company_site_scope_idx ON stock_pro.projects USING btree (company_id, site_id);
CREATE INDEX projects_company_status_idx ON stock_pro.projects USING btree (company_id, status);
CREATE INDEX projects_company_unit_scope_idx ON stock_pro.projects USING btree (company_id, unit_id);
CREATE INDEX projects_created_by_idx ON stock_pro.projects USING btree (created_by);
CREATE INDEX projects_project_manager_idx ON stock_pro.projects USING btree (project_manager_id);
CREATE INDEX projects_responsible_idx ON stock_pro.projects USING btree (company_id, responsible_user_id);
CREATE INDEX projects_responsible_user_id_idx ON stock_pro.projects USING btree (responsible_user_id);
CREATE INDEX purchase_order_items_order_idx ON stock_pro.purchase_order_items USING btree (company_id, purchase_order_id);
CREATE INDEX purchase_order_items_product_idx ON stock_pro.purchase_order_items USING btree (company_id, product_id);
CREATE INDEX purchase_orders_company_date_idx ON stock_pro.purchase_orders USING btree (company_id, order_date DESC);
CREATE INDEX purchase_orders_company_warehouse_idx ON stock_pro.purchase_orders USING btree (company_id, warehouse_id);
CREATE INDEX purchase_orders_created_by_idx ON stock_pro.purchase_orders USING btree (created_by);
CREATE INDEX purchase_orders_supplier_idx ON stock_pro.purchase_orders USING btree (company_id, supplier_id);
CREATE UNIQUE INDEX push_subscriptions_company_endpoint_uidx ON stock_pro.push_subscriptions USING btree (company_id, endpoint);
CREATE INDEX push_subscriptions_user_company_idx ON stock_pro.push_subscriptions USING btree (user_id, company_id);
CREATE INDEX sale_items_product_idx ON stock_pro.sale_items USING btree (company_id, product_id);
CREATE INDEX sale_items_sale_idx ON stock_pro.sale_items USING btree (company_id, sale_id);
CREATE INDEX sales_company_date_idx ON stock_pro.sales USING btree (company_id, sale_date DESC);
CREATE INDEX sales_created_by_idx ON stock_pro.sales USING btree (created_by);
CREATE INDEX sales_customer_idx ON stock_pro.sales USING btree (company_id, customer_id);
CREATE INDEX idx_spare_part_details_company_preferred_supplier ON stock_pro.spare_part_details USING btree (company_id, preferred_supplier_id);
CREATE INDEX spare_part_details_company_created_idx ON stock_pro.spare_part_details USING btree (company_id, created_at DESC);
CREATE INDEX spare_part_details_company_department_created_idx ON stock_pro.spare_part_details USING btree (company_id, department_id, created_at DESC);
CREATE INDEX spare_part_details_company_equipment_created_idx ON stock_pro.spare_part_details USING btree (company_id, equipment_id, created_at DESC);
CREATE INDEX spare_part_details_company_equipment_idx ON stock_pro.spare_part_details USING btree (company_id, equipment_id);
CREATE INDEX spare_part_details_company_location_idx ON stock_pro.spare_part_details USING btree (company_id, storage_location_id);
CREATE INDEX spare_part_details_company_part_idx ON stock_pro.spare_part_details USING btree (company_id, part_number);
CREATE INDEX spare_part_details_company_service_created_idx ON stock_pro.spare_part_details USING btree (company_id, service_id, created_at DESC);
CREATE INDEX spare_part_details_company_site_idx ON stock_pro.spare_part_details USING btree (company_id, site_id);
CREATE INDEX spare_part_details_company_unit_idx ON stock_pro.spare_part_details USING btree (company_id, unit_id);
CREATE INDEX spare_part_details_company_warehouse_idx ON stock_pro.spare_part_details USING btree (company_id, warehouse_id);
CREATE INDEX spare_part_details_department_fk_idx ON stock_pro.spare_part_details USING btree (department_id);
CREATE INDEX spare_part_details_equipment_fk_idx ON stock_pro.spare_part_details USING btree (equipment_id);
CREATE INDEX spare_part_details_location_fk_idx ON stock_pro.spare_part_details USING btree (storage_location_id);
CREATE INDEX spare_part_details_service_fk_idx ON stock_pro.spare_part_details USING btree (service_id);
CREATE INDEX spare_part_details_site_fk_idx ON stock_pro.spare_part_details USING btree (site_id);
CREATE INDEX spare_part_details_unit_fk_idx ON stock_pro.spare_part_details USING btree (unit_id);
CREATE INDEX spare_part_details_warehouse_fk_idx ON stock_pro.spare_part_details USING btree (warehouse_id);
CREATE INDEX spare_part_compat_product_idx ON stock_pro.spare_part_equipment_compatibility USING btree (company_id, product_id);
CREATE INDEX spare_part_equipment_compatibility_company_product_idx ON stock_pro.spare_part_equipment_compatibility USING btree (company_id, product_id) WHERE (product_id IS NOT NULL);
CREATE INDEX spare_part_equipment_compatibility_company_tag_idx ON stock_pro.spare_part_equipment_compatibility USING btree (company_id, equipment_tag);
CREATE INDEX spare_part_equipment_compatibility_equipment_idx ON stock_pro.spare_part_equipment_compatibility USING btree (company_id, equipment_id);
CREATE INDEX spare_part_equipment_compatibility_unit_idx ON stock_pro.spare_part_equipment_compatibility USING btree (company_id, unit_id);
CREATE INDEX idx_spare_part_repair_cycles_company_product ON stock_pro.spare_part_repair_cycles USING btree (company_id, product_id);
CREATE INDEX idx_spare_part_repair_cycles_created_by ON stock_pro.spare_part_repair_cycles USING btree (created_by);
CREATE INDEX spare_part_repair_cycles_open_idx ON stock_pro.spare_part_repair_cycles USING btree (company_id, status, expected_return_date);
CREATE INDEX idx_spare_part_request_items_company_request ON stock_pro.spare_part_request_items USING btree (company_id, request_id);
CREATE INDEX idx_spare_part_request_items_product ON stock_pro.spare_part_request_items USING btree (product_id);
CREATE INDEX idx_spare_part_request_items_request ON stock_pro.spare_part_request_items USING btree (request_id);
CREATE INDEX idx_spare_part_request_items_warehouse ON stock_pro.spare_part_request_items USING btree (warehouse_id);
CREATE INDEX spare_part_request_items_company_product_fk_idx ON stock_pro.spare_part_request_items USING btree (company_id, product_id);
CREATE INDEX spare_part_request_items_request_idx ON stock_pro.spare_part_request_items USING btree (company_id, request_id);
CREATE INDEX idx_spare_part_requests_prepared_by ON stock_pro.spare_part_requests USING btree (prepared_by);
CREATE INDEX idx_spare_part_requests_requested_by ON stock_pro.spare_part_requests USING btree (requested_by);
CREATE INDEX idx_spare_part_requests_reviewer_id ON stock_pro.spare_part_requests USING btree (reviewer_id);
CREATE INDEX spare_part_requests_company_department_created_idx ON stock_pro.spare_part_requests USING btree (company_id, department_id, created_at DESC);
CREATE INDEX spare_part_requests_company_status_idx ON stock_pro.spare_part_requests USING btree (company_id, status, created_at DESC);
CREATE INDEX spare_part_requests_company_unit_created_idx ON stock_pro.spare_part_requests USING btree (company_id, unit_id, created_at DESC);
CREATE INDEX spare_part_requests_department_fk_idx ON stock_pro.spare_part_requests USING btree (department_id);
CREATE INDEX spare_part_requests_equipment_fk_idx ON stock_pro.spare_part_requests USING btree (equipment_id);
CREATE INDEX spare_part_requests_requested_for_user_fk_idx ON stock_pro.spare_part_requests USING btree (requested_for_user_id);
CREATE INDEX spare_part_requests_service_fk_idx ON stock_pro.spare_part_requests USING btree (service_id);
CREATE INDEX spare_part_requests_site_fk_idx ON stock_pro.spare_part_requests USING btree (site_id);
CREATE INDEX spare_part_requests_unit_fk_idx ON stock_pro.spare_part_requests USING btree (unit_id);
CREATE INDEX idx_spare_part_reservations_company_warehouse ON stock_pro.spare_part_reservations USING btree (company_id, warehouse_id);
CREATE INDEX idx_spare_part_reservations_created_by ON stock_pro.spare_part_reservations USING btree (created_by);
CREATE INDEX spare_part_reservations_open_idx ON stock_pro.spare_part_reservations USING btree (company_id, product_id, warehouse_id, status);
CREATE INDEX idx_spare_part_supplier_quotes_company_supplier ON stock_pro.spare_part_supplier_quotes USING btree (company_id, supplier_id);
CREATE INDEX spare_part_supplier_quotes_product_idx ON stock_pro.spare_part_supplier_quotes USING btree (company_id, product_id, last_quoted_at DESC);
CREATE INDEX spare_part_unit_assignments_unit_idx ON stock_pro.spare_part_unit_assignments USING btree (company_id, unit_id);
CREATE INDEX idx_stock_lots_location_id ON stock_pro.stock_lots USING btree (location_id);
CREATE INDEX idx_stock_lots_product_id ON stock_pro.stock_lots USING btree (product_id);
CREATE INDEX idx_stock_lots_supplier_id ON stock_pro.stock_lots USING btree (supplier_id);
CREATE INDEX idx_stock_lots_warehouse_id ON stock_pro.stock_lots USING btree (warehouse_id);
CREATE INDEX stock_lots_company_product_fk_idx ON stock_pro.stock_lots USING btree (company_id, product_id);
CREATE INDEX stock_lots_expiry_idx ON stock_pro.stock_lots USING btree (company_id, expiry_date) WHERE (quantity_on_hand > (0)::numeric);
CREATE INDEX stock_lots_product_idx ON stock_pro.stock_lots USING btree (company_id, product_id, warehouse_id);
CREATE INDEX idx_stock_movements_location_id ON stock_pro.stock_movements USING btree (location_id);
CREATE INDEX idx_stock_movements_lot_id ON stock_pro.stock_movements USING btree (lot_id);
CREATE INDEX stock_movements_company_product_date_idx ON stock_pro.stock_movements USING btree (company_id, product_id, occurred_at DESC);
CREATE INDEX stock_movements_company_warehouse_idx ON stock_pro.stock_movements USING btree (company_id, warehouse_id, occurred_at DESC);
CREATE INDEX stock_movements_created_by_idx ON stock_pro.stock_movements USING btree (created_by);
CREATE INDEX stock_return_items_company_idx ON stock_pro.stock_return_items USING btree (company_id);
CREATE INDEX stock_return_items_company_product_fk_idx ON stock_pro.stock_return_items USING btree (company_id, product_id);
CREATE INDEX stock_return_items_product_idx ON stock_pro.stock_return_items USING btree (product_id);
CREATE INDEX stock_return_items_return_idx ON stock_pro.stock_return_items USING btree (return_id);
CREATE INDEX stock_returns_company_date_idx ON stock_pro.stock_returns USING btree (company_id, return_date DESC);
CREATE INDEX stock_returns_created_by_idx ON stock_pro.stock_returns USING btree (created_by);
CREATE INDEX stock_returns_customer_idx ON stock_pro.stock_returns USING btree (customer_id);
CREATE INDEX stock_returns_supplier_idx ON stock_pro.stock_returns USING btree (supplier_id);
CREATE INDEX stock_returns_warehouse_idx ON stock_pro.stock_returns USING btree (warehouse_id);
CREATE INDEX idx_stock_serial_numbers_location_id ON stock_pro.stock_serial_numbers USING btree (location_id);
CREATE INDEX idx_stock_serial_numbers_lot_id ON stock_pro.stock_serial_numbers USING btree (lot_id);
CREATE INDEX idx_stock_serial_numbers_product_id ON stock_pro.stock_serial_numbers USING btree (product_id);
CREATE INDEX idx_stock_serial_numbers_warehouse_id ON stock_pro.stock_serial_numbers USING btree (warehouse_id);
CREATE INDEX stock_transfer_items_company_idx ON stock_pro.stock_transfer_items USING btree (company_id);
CREATE INDEX stock_transfer_items_company_product_fk_idx ON stock_pro.stock_transfer_items USING btree (company_id, product_id);
CREATE INDEX stock_transfer_items_product_idx ON stock_pro.stock_transfer_items USING btree (product_id);
CREATE INDEX stock_transfer_items_transfer_idx ON stock_pro.stock_transfer_items USING btree (transfer_id);
CREATE INDEX idx_stock_transfers_approved_by ON stock_pro.stock_transfers USING btree (approved_by);
CREATE INDEX idx_stock_transfers_dispatched_by ON stock_pro.stock_transfers USING btree (dispatched_by);
CREATE INDEX idx_stock_transfers_received_by ON stock_pro.stock_transfers USING btree (received_by);
CREATE INDEX stock_transfers_company_created_idx ON stock_pro.stock_transfers USING btree (company_id, created_at DESC);
CREATE INDEX stock_transfers_created_by_idx ON stock_pro.stock_transfers USING btree (created_by);
CREATE INDEX stock_transfers_destination_idx ON stock_pro.stock_transfers USING btree (destination_warehouse_id);
CREATE INDEX stock_transfers_source_idx ON stock_pro.stock_transfers USING btree (source_warehouse_id);
CREATE INDEX idx_storage_locations_warehouse_id ON stock_pro.storage_locations USING btree (warehouse_id);
CREATE INDEX storage_locations_parent_idx ON stock_pro.storage_locations USING btree (parent_id);
CREATE INDEX storage_locations_warehouse_idx ON stock_pro.storage_locations USING btree (company_id, warehouse_id);
CREATE INDEX user_invitations_invited_by_idx ON stock_pro.user_invitations USING btree (invited_by);
CREATE INDEX user_module_permissions_user_id_idx ON stock_pro.user_module_permissions USING btree (user_id);
CREATE INDEX user_scope_assignments_lookup ON stock_pro.user_scope_assignments USING btree (company_id, user_id, scope_type, scope_id);
CREATE INDEX user_scope_assignments_scope_idx ON stock_pro.user_scope_assignments USING btree (company_id, scope_type, scope_id);
CREATE INDEX user_scope_assignments_user_fk_idx ON stock_pro.user_scope_assignments USING btree (user_id);
CREATE INDEX user_scope_assignments_user_idx ON stock_pro.user_scope_assignments USING btree (company_id, user_id);
CREATE INDEX warehouse_service_assignments_lookup ON stock_pro.warehouse_service_assignments USING btree (company_id, service_id, warehouse_id);
CREATE INDEX warehouse_unit_assignments_lookup ON stock_pro.warehouse_unit_assignments USING btree (company_id, unit_id, warehouse_id);
CREATE INDEX warehouse_user_access_lookup ON stock_pro.warehouse_user_access USING btree (company_id, user_id, warehouse_id);
CREATE INDEX idx_warehouses_company_department ON stock_pro.warehouses USING btree (company_id, department_id);
CREATE INDEX idx_warehouses_company_equipment ON stock_pro.warehouses USING btree (company_id, equipment_id);
CREATE INDEX warehouses_scope_service_idx ON stock_pro.warehouses USING btree (company_id, service_id);
CREATE INDEX warehouses_scope_site_idx ON stock_pro.warehouses USING btree (company_id, site_id);
CREATE INDEX warehouses_scope_unit_idx ON stock_pro.warehouses USING btree (company_id, unit_id);
create view stock_pro."stock_balances" with (security_invoker = true) as  SELECT company_id,
    product_id,
    warehouse_id,
    COALESCE(sum(
        CASE
            WHEN movement_type = ANY (ARRAY['opening'::text, 'purchase'::text, 'return_in'::text, 'transfer_in'::text, 'adjustment_in'::text]) THEN quantity
            WHEN movement_type = ANY (ARRAY['sale'::text, 'return_out'::text, 'transfer_out'::text, 'adjustment_out'::text]) THEN - quantity
            ELSE 0::numeric
        END), 0::numeric) AS quantity_on_hand
   FROM stock_movements sm
  GROUP BY company_id, product_id, warehouse_id;
alter table stock_pro."companies" add constraint "companies_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE RESTRICT;
alter table stock_pro."company_members" add constraint "company_members_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."company_members" add constraint "company_members_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."company_members" add constraint "company_members_reports_to_user_id_fkey" FOREIGN KEY (reports_to_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."company_members" add constraint "company_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."customers" add constraint "customers_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."expenses" add constraint "expenses_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."expenses" add constraint "expenses_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_company_count_fk" FOREIGN KEY (company_id, count_id) REFERENCES inventory_counts(company_id, id) ON DELETE CASCADE;
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_company_product_fk" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_count_id_fkey" FOREIGN KEY (count_id) REFERENCES inventory_counts(id) ON DELETE CASCADE;
alter table stock_pro."inventory_count_items" add constraint "inventory_count_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."inventory_counts" add constraint "inventory_counts_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."inventory_counts" add constraint "inventory_counts_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id);
alter table stock_pro."notifications" add constraint "notifications_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."notifications" add constraint "notifications_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."notifications" add constraint "notifications_recipient_user_id_fkey" FOREIGN KEY (recipient_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."org_departments" add constraint "org_departments_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_departments" add constraint "org_departments_company_id_service_id_fkey" FOREIGN KEY (company_id, service_id) REFERENCES org_services(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_departments" add constraint "org_departments_company_id_site_id_fkey" FOREIGN KEY (company_id, site_id) REFERENCES org_sites(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_departments" add constraint "org_departments_company_id_unit_id_fkey" FOREIGN KEY (company_id, unit_id) REFERENCES org_units(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_department_id_fkey" FOREIGN KEY (company_id, department_id) REFERENCES org_departments(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_service_id_fkey" FOREIGN KEY (company_id, service_id) REFERENCES org_services(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_site_id_fkey" FOREIGN KEY (company_id, site_id) REFERENCES org_sites(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_equipment" add constraint "org_equipment_company_id_unit_id_fkey" FOREIGN KEY (company_id, unit_id) REFERENCES org_units(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_managements" add constraint "org_managements_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_services" add constraint "org_services_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_services" add constraint "org_services_company_id_site_id_fkey" FOREIGN KEY (company_id, site_id) REFERENCES org_sites(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_services" add constraint "org_services_company_id_unit_id_fkey" FOREIGN KEY (company_id, unit_id) REFERENCES org_units(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_services" add constraint "org_services_management_fk" FOREIGN KEY (company_id, management_id) REFERENCES org_managements(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_sites" add constraint "org_sites_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_sites" add constraint "org_sites_company_management_fk" FOREIGN KEY (company_id, management_id) REFERENCES org_managements(company_id, id) ON DELETE SET NULL (management_id);
alter table stock_pro."org_sites" add constraint "org_sites_service_fk" FOREIGN KEY (company_id, service_id) REFERENCES org_services(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_units" add constraint "org_units_company_department_fk" FOREIGN KEY (company_id, department_id) REFERENCES org_departments(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_units" add constraint "org_units_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."org_units" add constraint "org_units_company_id_site_id_fkey" FOREIGN KEY (company_id, site_id) REFERENCES org_sites(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."org_units" add constraint "org_units_company_service_fk" FOREIGN KEY (company_id, service_id) REFERENCES org_services(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."payment_transactions" add constraint "payment_transactions_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."payment_transactions" add constraint "payment_transactions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."payment_transactions" add constraint "payment_transactions_purchase_order_id_fkey" FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id);
alter table stock_pro."payment_transactions" add constraint "payment_transactions_sale_id_fkey" FOREIGN KEY (sale_id) REFERENCES sales(id);
alter table stock_pro."product_categories" add constraint "product_categories_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."product_categories" add constraint "product_categories_parent_same_company_fkey" FOREIGN KEY (company_id, parent_id) REFERENCES product_categories(company_id, id) ON DELETE SET NULL (parent_id);
alter table stock_pro."products" add constraint "products_category_same_company_fkey" FOREIGN KEY (company_id, category_id) REFERENCES product_categories(company_id, id) ON DELETE SET NULL (category_id);
alter table stock_pro."products" add constraint "products_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_activity" add constraint "project_activity_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."project_activity" add constraint "project_activity_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_activity" add constraint "project_activity_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_activity" add constraint "project_activity_task_fk" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_change_requests" add constraint "project_change_requests_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_change_requests" add constraint "project_change_requests_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_change_requests" add constraint "project_change_requests_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_change_requests" add constraint "project_change_requests_requested_by_fkey" FOREIGN KEY (requested_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_documents" add constraint "project_documents_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_documents" add constraint "project_documents_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_documents" add constraint "project_documents_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_issues" add constraint "project_issues_assigned_to_fkey" FOREIGN KEY (assigned_to) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."project_issues" add constraint "project_issues_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_issues" add constraint "project_issues_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_issues" add constraint "project_issues_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_meetings" add constraint "project_meetings_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_meetings" add constraint "project_meetings_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_meetings" add constraint "project_meetings_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_milestones" add constraint "project_milestones_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_milestones" add constraint "project_milestones_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_milestones" add constraint "project_milestones_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."project_milestones" add constraint "project_milestones_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_raci" add constraint "project_raci_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_raci" add constraint "project_raci_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_raci" add constraint "project_raci_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_raci" add constraint "project_raci_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_raci" add constraint "project_raci_task_scope_fk" FOREIGN KEY (company_id, project_id, task_id) REFERENCES project_tasks(company_id, project_id, id) ON DELETE CASCADE;
alter table stock_pro."project_raci" add constraint "project_raci_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."project_risks" add constraint "project_risks_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_risks" add constraint "project_risks_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_risks" add constraint "project_risks_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."project_risks" add constraint "project_risks_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_assigned_by_fkey" FOREIGN KEY (assigned_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_task_scope_fk" FOREIGN KEY (company_id, project_id, task_id) REFERENCES project_tasks(company_id, project_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_assignees" add constraint "project_task_assignees_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."project_task_comments" add constraint "project_task_comments_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_task_comments" add constraint "project_task_comments_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_comments" add constraint "project_task_comments_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_task_comments" add constraint "project_task_comments_task_scope_fk" FOREIGN KEY (company_id, project_id, task_id) REFERENCES project_tasks(company_id, project_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_comments" add constraint "project_task_comments_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_depends_on_task_id_fkey" FOREIGN KEY (depends_on_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_parent_scope_fk" FOREIGN KEY (company_id, project_id, depends_on_task_id) REFERENCES project_tasks(company_id, project_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
alter table stock_pro."project_task_dependencies" add constraint "project_task_dependencies_task_scope_fk" FOREIGN KEY (company_id, project_id, task_id) REFERENCES project_tasks(company_id, project_id, id) ON DELETE CASCADE;
alter table stock_pro."project_tasks" add constraint "project_tasks_assigned_to_fkey" FOREIGN KEY (assigned_to) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."project_tasks" add constraint "project_tasks_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_tasks" add constraint "project_tasks_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_tasks" add constraint "project_tasks_parent_task_id_fkey" FOREIGN KEY (parent_task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
alter table stock_pro."project_tasks" add constraint "project_tasks_project_fk" FOREIGN KEY (company_id, project_id) REFERENCES projects(company_id, id) ON DELETE CASCADE;
alter table stock_pro."project_team_members" add constraint "project_team_members_assigned_by_fkey" FOREIGN KEY (assigned_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."project_team_members" add constraint "project_team_members_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."project_team_members" add constraint "project_team_members_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table stock_pro."project_team_members" add constraint "project_team_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."projects" add constraint "projects_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."projects" add constraint "projects_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."projects" add constraint "projects_management_id_fkey" FOREIGN KEY (management_id) REFERENCES org_managements(id) ON DELETE SET NULL;
alter table stock_pro."projects" add constraint "projects_project_manager_id_fkey" FOREIGN KEY (project_manager_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."projects" add constraint "projects_responsible_user_id_fkey" FOREIGN KEY (responsible_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."purchase_order_items" add constraint "purchase_order_items_company_id_purchase_order_id_fkey" FOREIGN KEY (company_id, purchase_order_id) REFERENCES purchase_orders(company_id, id) ON DELETE CASCADE;
alter table stock_pro."purchase_orders" add constraint "purchase_orders_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."purchase_orders" add constraint "purchase_orders_company_warehouse_fk" FOREIGN KEY (company_id, warehouse_id) REFERENCES warehouses(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."purchase_orders" add constraint "purchase_orders_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."purchase_orders" add constraint "purchase_orders_supplier_same_company_fkey" FOREIGN KEY (company_id, supplier_id) REFERENCES suppliers(company_id, id) ON DELETE SET NULL (supplier_id);
alter table stock_pro."push_subscriptions" add constraint "push_subscriptions_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."push_subscriptions" add constraint "push_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."sale_items" add constraint "sale_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."sale_items" add constraint "sale_items_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."sale_items" add constraint "sale_items_company_id_sale_id_fkey" FOREIGN KEY (company_id, sale_id) REFERENCES sales(company_id, id) ON DELETE CASCADE;
alter table stock_pro."sales" add constraint "sales_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."sales" add constraint "sales_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."sales" add constraint "sales_customer_same_company_fkey" FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE SET NULL (customer_id);
alter table stock_pro."spare_part_details" add constraint "spare_part_details_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_company_id_preferred_supplier_id_fkey" FOREIGN KEY (company_id, preferred_supplier_id) REFERENCES suppliers(company_id, id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE CASCADE;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_department_id_fkey" FOREIGN KEY (department_id) REFERENCES org_departments(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_equipment_id_fkey" FOREIGN KEY (equipment_id) REFERENCES org_equipment(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_service_id_fkey" FOREIGN KEY (service_id) REFERENCES org_services(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_site_id_fkey" FOREIGN KEY (site_id) REFERENCES org_sites(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_storage_location_id_fkey" FOREIGN KEY (storage_location_id) REFERENCES storage_locations(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES org_units(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_details" add constraint "spare_part_details_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE CASCADE;
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_equipment_id_fkey" FOREIGN KEY (equipment_id) REFERENCES org_equipment(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_equipment_compatibility" add constraint "spare_part_equipment_compatibility_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES org_units(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."spare_part_repair_cycles" add constraint "spare_part_repair_cycles_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_company_product_fk" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_company_request_fk" FOREIGN KEY (company_id, request_id) REFERENCES spare_part_requests(company_id, id) ON DELETE CASCADE;
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_request_id_fkey" FOREIGN KEY (request_id) REFERENCES spare_part_requests(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_request_items" add constraint "spare_part_request_items_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_department_id_fkey" FOREIGN KEY (department_id) REFERENCES org_departments(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_equipment_id_fkey" FOREIGN KEY (equipment_id) REFERENCES org_equipment(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_prepared_by_fkey" FOREIGN KEY (prepared_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_requested_by_fkey" FOREIGN KEY (requested_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_requested_for_user_id_fkey" FOREIGN KEY (requested_for_user_id) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_reviewer_id_fkey" FOREIGN KEY (reviewer_id) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_service_id_fkey" FOREIGN KEY (service_id) REFERENCES org_services(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_site_id_fkey" FOREIGN KEY (site_id) REFERENCES org_sites(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_requests" add constraint "spare_part_requests_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES org_units(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_company_id_warehouse_id_fkey" FOREIGN KEY (company_id, warehouse_id) REFERENCES warehouses(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."spare_part_reservations" add constraint "spare_part_reservations_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE CASCADE;
alter table stock_pro."spare_part_supplier_quotes" add constraint "spare_part_supplier_quotes_company_id_supplier_id_fkey" FOREIGN KEY (company_id, supplier_id) REFERENCES suppliers(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."spare_part_unit_assignments" add constraint "spare_part_unit_assignments_detail_fk" FOREIGN KEY (company_id, product_id) REFERENCES spare_part_details(company_id, product_id) ON DELETE CASCADE;
alter table stock_pro."spare_part_unit_assignments" add constraint "spare_part_unit_assignments_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES org_units(id) ON DELETE CASCADE;
alter table stock_pro."stock_lots" add constraint "stock_lots_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_lots" add constraint "stock_lots_company_product_fk" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."stock_lots" add constraint "stock_lots_location_id_fkey" FOREIGN KEY (location_id) REFERENCES storage_locations(id) ON DELETE RESTRICT;
alter table stock_pro."stock_lots" add constraint "stock_lots_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
alter table stock_pro."stock_lots" add constraint "stock_lots_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL;
alter table stock_pro."stock_lots" add constraint "stock_lots_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT;
alter table stock_pro."stock_movements" add constraint "stock_movements_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_movements" add constraint "stock_movements_company_id_product_id_fkey" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."stock_movements" add constraint "stock_movements_company_id_warehouse_id_fkey" FOREIGN KEY (company_id, warehouse_id) REFERENCES warehouses(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."stock_movements" add constraint "stock_movements_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id) ON DELETE SET NULL;
alter table stock_pro."stock_movements" add constraint "stock_movements_location_id_fkey" FOREIGN KEY (location_id) REFERENCES storage_locations(id) ON DELETE RESTRICT;
alter table stock_pro."stock_movements" add constraint "stock_movements_lot_id_fkey" FOREIGN KEY (lot_id) REFERENCES stock_lots(id) ON DELETE RESTRICT;
alter table stock_pro."stock_return_items" add constraint "stock_return_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_return_items" add constraint "stock_return_items_company_product_fk" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."stock_return_items" add constraint "stock_return_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table stock_pro."stock_return_items" add constraint "stock_return_items_return_id_fkey" FOREIGN KEY (return_id) REFERENCES stock_returns(id) ON DELETE CASCADE;
alter table stock_pro."stock_returns" add constraint "stock_returns_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_returns" add constraint "stock_returns_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."stock_returns" add constraint "stock_returns_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customers(id);
alter table stock_pro."stock_returns" add constraint "stock_returns_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id);
alter table stock_pro."stock_returns" add constraint "stock_returns_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id);
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_location_id_fkey" FOREIGN KEY (location_id) REFERENCES storage_locations(id) ON DELETE RESTRICT;
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_lot_id_fkey" FOREIGN KEY (lot_id) REFERENCES stock_lots(id) ON DELETE RESTRICT;
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
alter table stock_pro."stock_serial_numbers" add constraint "stock_serial_numbers_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT;
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_company_product_fk" FOREIGN KEY (company_id, product_id) REFERENCES products(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table stock_pro."stock_transfer_items" add constraint "stock_transfer_items_transfer_id_fkey" FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE;
alter table stock_pro."stock_transfers" add constraint "stock_transfers_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."stock_transfers" add constraint "stock_transfers_created_by_fkey" FOREIGN KEY (created_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_destination_warehouse_id_fkey" FOREIGN KEY (destination_warehouse_id) REFERENCES warehouses(id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_dispatched_by_fkey" FOREIGN KEY (dispatched_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_received_by_fkey" FOREIGN KEY (received_by) REFERENCES stock_pro_private.authors(id);
alter table stock_pro."stock_transfers" add constraint "stock_transfers_source_warehouse_id_fkey" FOREIGN KEY (source_warehouse_id) REFERENCES warehouses(id);
alter table stock_pro."storage_locations" add constraint "storage_locations_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."storage_locations" add constraint "storage_locations_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES storage_locations(id) ON DELETE RESTRICT;
alter table stock_pro."storage_locations" add constraint "storage_locations_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT;
alter table stock_pro."suppliers" add constraint "suppliers_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."user_invitations" add constraint "user_invitations_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."user_invitations" add constraint "user_invitations_invited_by_fkey" FOREIGN KEY (invited_by) REFERENCES stock_pro_private.authors(id) ON DELETE RESTRICT;
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_company_id_user_id_fkey" FOREIGN KEY (company_id, user_id) REFERENCES company_members(company_id, user_id) ON DELETE CASCADE;
alter table stock_pro."user_module_permissions" add constraint "user_module_permissions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."user_scope_assignments" add constraint "user_scope_assignments_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."user_scope_assignments" add constraint "user_scope_assignments_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_service_assignments" add constraint "warehouse_service_assignments_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_service_assignments" add constraint "warehouse_service_assignments_service_id_fkey" FOREIGN KEY (service_id) REFERENCES org_services(id) ON DELETE RESTRICT;
alter table stock_pro."warehouse_service_assignments" add constraint "warehouse_service_assignments_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_unit_assignments" add constraint "warehouse_unit_assignments_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_unit_assignments" add constraint "warehouse_unit_assignments_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES org_units(id) ON DELETE RESTRICT;
alter table stock_pro."warehouse_unit_assignments" add constraint "warehouse_unit_assignments_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_user_access" add constraint "warehouse_user_access_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_user_access" add constraint "warehouse_user_access_user_id_fkey" FOREIGN KEY (user_id) REFERENCES stock_pro_private.authors(id) ON DELETE CASCADE;
alter table stock_pro."warehouse_user_access" add constraint "warehouse_user_access_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE;
alter table stock_pro."warehouses" add constraint "warehouses_company_department_fk" FOREIGN KEY (company_id, department_id) REFERENCES org_departments(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."warehouses" add constraint "warehouses_company_equipment_fk" FOREIGN KEY (company_id, equipment_id) REFERENCES org_equipment(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."warehouses" add constraint "warehouses_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
alter table stock_pro."warehouses" add constraint "warehouses_company_service_fk" FOREIGN KEY (company_id, service_id) REFERENCES org_services(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."warehouses" add constraint "warehouses_company_site_fk" FOREIGN KEY (company_id, site_id) REFERENCES org_sites(company_id, id) ON DELETE RESTRICT;
alter table stock_pro."warehouses" add constraint "warehouses_company_unit_fk" FOREIGN KEY (company_id, unit_id) REFERENCES org_units(company_id, id) ON DELETE RESTRICT;
reset search_path;
