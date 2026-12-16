-- AI Maintenance Intelligence (16 déc 2026) : tables additives, aucune table existante modifiée.
-- Accès uniquement par le serveur Engineering (clé serveur) ; RLS activé sans policy et droits retirés à anon/authenticated.

create table if not exists public.ai_parametres (
  cle text primary key,
  valeur jsonb not null default '{}'::jsonb,
  modifie_par text,
  modifie_le timestamptz not null default now()
);

create table if not exists public.ai_analyses (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  effectif_id uuid,
  admin_nom text,
  type text not null,
  titre text,
  machine text,
  unite text,
  periode_debut text,
  periode_fin text,
  question text,
  sources jsonb not null default '[]'::jsonb,
  resultat jsonb not null default '{}'::jsonb,
  confiance text,
  statut_validation text not null default 'a_valider',
  valide_par text,
  valide_le timestamptz,
  commentaire_validation text,
  fournisseur text,
  modele text,
  tokens_entree integer,
  tokens_sortie integer,
  cout_estime numeric(12,6),
  cle_cache text,
  duree_ms integer,
  archive boolean not null default false
);
create index if not exists ai_analyses_cree_le_idx on public.ai_analyses (cree_le desc);
create index if not exists ai_analyses_cle_cache_idx on public.ai_analyses (cle_cache);
create index if not exists ai_analyses_machine_idx on public.ai_analyses (machine);

create table if not exists public.ai_recommandations (
  id bigint generated always as identity primary key,
  analyse_id bigint references public.ai_analyses(id) on delete set null,
  cree_le timestamptz not null default now(),
  machine text,
  unite text,
  categorie text,
  action text not null,
  priorite text,
  justification text,
  resultat_attendu text,
  origine text not null default 'moteur',
  statut text not null default 'proposee',
  modifie_par text,
  modifie_le timestamptz,
  commentaire text
);
create index if not exists ai_recommandations_machine_idx on public.ai_recommandations (machine);

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  effectif_id uuid,
  admin_nom text,
  operation text not null,
  fournisseur text,
  modele text,
  tokens_entree integer,
  tokens_sortie integer,
  cout_estime numeric(12,6),
  statut text not null,
  depuis_cache boolean not null default false,
  erreur text,
  duree_ms integer
);
create index if not exists ai_usage_cree_le_idx on public.ai_usage (cree_le desc);

-- Journal des actions (ouverture du module, validations, suppressions, paramètres).
create table if not exists public.ai_journal (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  effectif_id uuid,
  admin_nom text,
  action text not null,
  cible text,
  details jsonb not null default '{}'::jsonb
);

do $$
declare t text;
begin
  foreach t in array array['ai_parametres','ai_analyses','ai_recommandations','ai_usage','ai_journal'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
