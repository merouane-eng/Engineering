-- N° de commande d'achat (CA) : champ texte facultatif de la pièce (demande de Merouane, 22 déc).
-- Additif, nullable : la production l'ignore. La table stk_commandes_achat (20261222170000), créée avant cette précision, reste inutilisée.
alter table public.stk_pieces add column if not exists numero_ca text;
