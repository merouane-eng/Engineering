-- Informations de la société et logo, affichés sur tous les documents imprimés (additif).
-- Une seule ligne (id = 1). Le logo est stocké en data URL (image réduite côté navigateur).
create table if not exists public.app_societe (
  id smallint primary key default 1 check (id = 1),
  nom text,
  activite text,
  adresse text,
  ville text,
  pays text,
  telephone text,
  email text,
  site_web text,
  registre_commerce text,
  nif text,
  nis text,
  article_imposition text,
  pied_de_page text,
  couleur text,
  logo text,
  modifie_par text,
  modifie_le timestamptz not null default now()
);
alter table public.app_societe enable row level security;
revoke all on public.app_societe from anon, authenticated;
