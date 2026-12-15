-- Pièces dédiées à une unité Engineering et à un magasin / emplacement ; plan 2D des magasins.
-- Changement additif uniquement (colonnes nullables ou avec valeur par défaut).
alter table public.stk_pieces
  add column if not exists unite_affectee text,
  add column if not exists magasin_id bigint references public.stk_magasins(id) on delete set null,
  add column if not exists emplacement_id bigint references public.stk_emplacements(id) on delete set null;
create index if not exists stk_pieces_unite_affectee_idx on public.stk_pieces(unite_affectee);
create index if not exists stk_pieces_magasin_idx on public.stk_pieces(magasin_id);

alter table public.stk_magasins
  add column if not exists plan_colonnes integer not null default 12 check (plan_colonnes between 2 and 40),
  add column if not exists plan_lignes integer not null default 8 check (plan_lignes between 2 and 40);

alter table public.stk_emplacements
  add column if not exists type text not null default 'Rayonnage',
  add column if not exists pos_x integer check (pos_x >= 0),
  add column if not exists pos_y integer check (pos_y >= 0),
  add column if not exists largeur integer not null default 1 check (largeur between 1 and 40),
  add column if not exists hauteur integer not null default 1 check (hauteur between 1 and 40),
  add column if not exists couleur text;
