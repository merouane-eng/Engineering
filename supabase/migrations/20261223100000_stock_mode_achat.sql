-- Mode d'achat d'une réception (demande de Merouane, 23 déc) : « Bagage personnel » ou « Acheteur » pour une pièce importée,
-- « Cash » ou « Acheteur » pour une pièce locale. Sur la pièce : le dernier mode utilisé ; sur le mouvement : celui de la réception.
-- Additif, nullable : la production l'ignore.
alter table public.stk_pieces add column if not exists mode_achat text;
alter table public.stk_mouvements add column if not exists mode_achat text;
notify pgrst, 'reload schema';
