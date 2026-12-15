-- Bons de sortie créés depuis la saisie de panne : lien vers le work order (ajout de colonnes nullables).
alter table public.stk_bons add column if not exists origine text not null default 'Manuelle';
alter table public.stk_bons add column if not exists panne_id bigint;
alter table public.stk_bons add column if not exists wo text;
create index if not exists stk_bons_panne_idx on public.stk_bons(panne_id);
