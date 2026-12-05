-- Engineering -> Gestion Stock Pro access assignments (SOPHAL only)
-- Apply ONLY to the Supabase project used by Engineering, after verifying its project ref.
-- This migration does not modify the Gestion Stock Pro database.

create table if not exists public.engineering_stock_access (
  engineering_user_id text primary key,
  engineering_username text not null,
  company_id uuid not null default '496c6d2b-df22-4859-af96-48196b0a39c3',
  enabled boolean not null default false,
  stock_auth_user_id uuid null,
  permissions jsonb not null default '{}'::jsonb,
  warehouse_ids uuid[] not null default '{}'::uuid[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text null,
  constraint engineering_stock_access_sophal_only
    check (company_id = '496c6d2b-df22-4859-af96-48196b0a39c3'),
  constraint engineering_stock_access_permissions_object
    check (jsonb_typeof(permissions) = 'object')
);

create index if not exists engineering_stock_access_enabled_idx
  on public.engineering_stock_access (enabled)
  where enabled = true;

alter table public.engineering_stock_access enable row level security;
revoke all on table public.engineering_stock_access from anon, authenticated;
grant all on table public.engineering_stock_access to service_role;

comment on table public.engineering_stock_access is
  'Server-managed Engineering user assignments for SOPHAL Gestion Stock Pro access. Never expose directly to browser clients.';
