-- Pièces locales / importées et prix en devise (additif : prix_unitaire reste le prix en DA utilisé par la production).
alter table public.stk_pieces
  add column if not exists origine text check (origine is null or origine in ('Locale','Importée')),
  add column if not exists pays_origine text,
  add column if not exists fournisseur text,
  add column if not exists delai_appro_jours integer check (delai_appro_jours is null or delai_appro_jours >= 0),
  add column if not exists devise text check (devise is null or devise in ('DZD','USD','EUR')),
  add column if not exists prix_devise numeric check (prix_devise is null or prix_devise >= 0),
  add column if not exists taux_change numeric,
  add column if not exists taux_date timestamptz;
-- Taux de change vers le dinar (1 devise = taux DA) : automatique (relu au plus toutes les 6 h) ou fixé à la main.
create table if not exists public.stk_taux_change (
  devise text primary key check (devise in ('USD','EUR')),
  taux numeric not null check (taux > 0),
  source text not null default 'auto' check (source in ('auto','manuel')),
  maj_le timestamptz not null default now(),
  maj_par text
);
alter table public.stk_taux_change enable row level security;
revoke all on public.stk_taux_change from anon, authenticated;
