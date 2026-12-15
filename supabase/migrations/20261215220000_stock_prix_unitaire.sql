-- Prix unitaire facultatif des pièces et coût figé sur chaque mouvement (calcul du coût de maintenance).
-- Changement additif : colonnes nullables + trigger qui recopie le prix courant de la pièce à l'insertion.
alter table public.stk_pieces add column if not exists prix_unitaire numeric(14,2) check (prix_unitaire is null or prix_unitaire >= 0);
alter table public.stk_mouvements add column if not exists prix_unitaire numeric(14,2);

create or replace function public.stk_mouvement_prix() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.prix_unitaire is null then
    select p.prix_unitaire into new.prix_unitaire from public.stk_pieces p where p.id = new.piece_id;
  end if;
  return new;
end $$;
revoke all on function public.stk_mouvement_prix() from public, anon, authenticated;

create or replace trigger stk_mouvements_prix before insert on public.stk_mouvements
  for each row execute function public.stk_mouvement_prix();
