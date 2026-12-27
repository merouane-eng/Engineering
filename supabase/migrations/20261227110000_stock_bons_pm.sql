-- PM à l'origine d'un bon de sortie (pièces demandées à la réalisation). Additif, facultatif.
alter table public.stk_bons add column if not exists pm_programmee_id bigint;
