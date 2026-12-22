-- Liste nominative des personnes autorisées à voir le module Stock (hors administrateurs).
-- Additif : la production actuelle ne lit pas cette table.
create table if not exists public.stk_acces (
  effectif_id uuid primary key references public.effectif(id) on delete cascade,
  ajoute_par text,
  created_at timestamptz not null default now()
);
alter table public.stk_acces enable row level security;
revoke all on public.stk_acces from anon, authenticated;
