-- Skill matrix : personnes retirées de la matrice par un administrateur (additif).
create table if not exists public.skm_exclusions (
  groupe text not null,
  effectif_id uuid not null,
  exclu_par text,
  created_at timestamptz not null default now(),
  primary key (groupe, effectif_id)
);
alter table public.skm_exclusions enable row level security;
revoke all on public.skm_exclusions from anon, authenticated;
