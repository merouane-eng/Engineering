-- Réapprovisionnement : case « En commande » sur la pièce (décochée automatiquement à la réception).
-- Additif et rétro-compatible : la production ignore cette colonne.
alter table public.stk_pieces add column if not exists en_commande boolean not null default false;
alter table public.stk_pieces add column if not exists en_commande_le timestamptz;
