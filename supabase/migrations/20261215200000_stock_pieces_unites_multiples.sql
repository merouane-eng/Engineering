-- Une pièce peut être dédiée à plusieurs unités (additif ; unite_affectee reste rempli avec la première unité).
alter table public.stk_pieces add column if not exists unites_affectees text[] not null default '{}';
update public.stk_pieces set unites_affectees = array[unite_affectee] where unite_affectee is not null and cardinality(unites_affectees)=0;
create index if not exists stk_pieces_unites_affectees_idx on public.stk_pieces using gin(unites_affectees);
