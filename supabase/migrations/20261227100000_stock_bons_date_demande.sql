-- Date de demande choisie dans le formulaire « Demande de pièces » (additif, facultatif).
alter table public.stk_bons add column if not exists date_demande date;
