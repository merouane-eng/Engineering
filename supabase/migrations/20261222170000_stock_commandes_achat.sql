-- Commandes d'achat (CA) du Stock, créées facultativement depuis le formulaire pièce. Table additive : la production l'ignore.
create table if not exists public.stk_commandes_achat (
  id bigint generated always as identity primary key,
  numero text not null,
  piece_id bigint references public.stk_pieces(id) on delete set null,
  fournisseur_id bigint references public.stk_fournisseurs(id) on delete set null,
  fournisseur text,
  magasin_id bigint references public.stk_magasins(id) on delete set null,
  quantite numeric not null check (quantite > 0),
  prix_unitaire numeric check (prix_unitaire is null or prix_unitaire >= 0),
  devise text not null default 'DZD' check (devise in ('DZD','USD','EUR')),
  date_commande date not null default current_date,
  date_livraison_prevue date,
  statut text not null default 'Brouillon' check (statut in ('Brouillon','Envoyée','Reçue partiellement','Reçue','Annulée')),
  notes text,
  cree_par text,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz
);
create unique index if not exists stk_commandes_achat_numero_uniq on public.stk_commandes_achat (lower(numero));
create index if not exists stk_commandes_achat_piece_idx on public.stk_commandes_achat (piece_id);
alter table public.stk_commandes_achat enable row level security;
revoke all on public.stk_commandes_achat from anon, authenticated;
