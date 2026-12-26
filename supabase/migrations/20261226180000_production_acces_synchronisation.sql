-- Production : accès nominatif, responsable par unité, heure de début du poste et arrêts synchronisés (additif).
create table if not exists public.prd_acces (
  effectif_id uuid primary key references public.effectif(id) on delete cascade,
  role text not null default 'responsable' check (role in ('responsable','lecture')),
  unites text[] not null default '{}', -- vide = toutes les unités
  ajoute_par text,
  updated_at timestamptz not null default now()
);
create table if not exists public.prd_unites (
  unite text primary key,
  responsable text not null default '',
  modifie_par text,
  updated_at timestamptz not null default now()
);
alter table public.prd_saisies add column if not exists responsable text not null default '';
alter table public.prd_saisies add column if not exists heure_debut text;
-- Pannes (wo:ID) et PM (pm:ID) que l'utilisateur a choisi de ne pas compter.
alter table public.prd_saisies add column if not exists exclus jsonb not null default '[]'::jsonb;
alter table public.prd_parametres add column if not exists equipes jsonb not null default '{"matin":"06:00","apres_midi":"14:00","nuit":"22:00","journee":"08:00"}'::jsonb;
alter table public.prd_acces enable row level security;
alter table public.prd_unites enable row level security;
revoke all on public.prd_acces, public.prd_unites from anon, authenticated;
