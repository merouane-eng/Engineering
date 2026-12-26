-- Module Production (TRS) : tables additives, lues et écrites par le serveur seulement.
create table if not exists public.prd_cadences (
  id bigint generated always as identity primary key,
  machine_tag text not null,
  produit text not null,
  cadence_heure numeric not null check (cadence_heure > 0),
  cadence_base text not null default 'h' check (cadence_base in ('h','min')),
  unite_comptee text not null default 'unités',
  modifie_par text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists prd_cadences_machine_produit_uq on public.prd_cadences (machine_tag, lower(produit));

create table if not exists public.prd_saisies (
  id bigint generated always as identity primary key,
  date_jour date not null,
  equipe text not null check (equipe in ('matin','apres_midi','nuit','journee')),
  machine_tag text not null,
  unite text not null,
  produit text not null,
  lot text not null default '',
  unite_comptee text not null default 'unités',
  -- Cadence copiée à la saisie : modifier une cadence ne change pas le TRS déjà enregistré.
  cadence_heure numeric not null check (cadence_heure > 0),
  cadence_base text not null default 'h' check (cadence_base in ('h','min')),
  minutes_ouverture integer not null check (minutes_ouverture between 1 and 1440),
  arrets jsonb not null default '[]'::jsonb check (jsonb_typeof(arrets) = 'array'),
  qte_totale numeric not null check (qte_totale >= 0),
  qte_rebut numeric not null default 0 check (qte_rebut >= 0),
  commentaire text not null default '',
  cree_par text,
  modifie_par text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (qte_rebut <= qte_totale)
);
create unique index if not exists prd_saisies_poste_uq on public.prd_saisies (machine_tag, date_jour, equipe, lower(produit), lower(lot));
create index if not exists prd_saisies_date_idx on public.prd_saisies (date_jour desc);

create table if not exists public.prd_parametres (
  id smallint primary key default 1 check (id = 1),
  objectif_trs numeric not null default 85 check (objectif_trs between 1 and 100),
  modifie_par text,
  updated_at timestamptz not null default now()
);
insert into public.prd_parametres (id) values (1) on conflict do nothing;

alter table public.prd_cadences enable row level security;
alter table public.prd_saisies enable row level security;
alter table public.prd_parametres enable row level security;
revoke all on public.prd_cadences, public.prd_saisies, public.prd_parametres from anon, authenticated;
