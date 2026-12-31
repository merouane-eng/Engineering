-- Repère de la base active par environnement (production / test), lu par le serveur à la place
-- de Neon pour que Neon puisse s'endormir. Additif ; accès serveur seulement (service_role).
create table if not exists public.engineering_bascule (
  id text primary key,
  base text not null default 'supabase' check (base in ('supabase','neon')),
  statut text not null default 'normal',
  statut_depuis timestamptz,
  change_le timestamptz,
  confirme_jusqua timestamptz,
  maj_le timestamptz default now()
);
alter table public.engineering_bascule enable row level security;
revoke all on table public.engineering_bascule from anon, authenticated;
grant select, insert, update on table public.engineering_bascule to service_role;
