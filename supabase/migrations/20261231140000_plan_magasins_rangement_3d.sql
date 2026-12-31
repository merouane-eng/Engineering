-- Plan des magasins en 3D : travées d'un rack et position exacte (étage, travée) de chaque pièce dans son emplacement.
-- Additif : la production actuelle continue de fonctionner sans ces éléments.
alter table public.stk_emplacements add column if not exists nb_travees integer check (nb_travees between 1 and 50);
create table if not exists public.stk_rangements (
  piece_id bigint not null references public.stk_pieces(id) on delete cascade,
  emplacement_id bigint not null references public.stk_emplacements(id) on delete cascade,
  niveau integer check (niveau between 1 and 50),
  travee integer check (travee between 1 and 50),
  modifie_par text,
  modifie_le timestamptz not null default now(),
  primary key (piece_id, emplacement_id)
);
create index if not exists stk_rangements_emplacement_idx on public.stk_rangements(emplacement_id);
alter table public.stk_rangements enable row level security;
revoke all on public.stk_rangements from anon, authenticated;
grant select, insert, update, delete on public.stk_rangements to service_role;
-- Travées écrites dans les descriptions du plan « Centralized Engineering Store ».
update public.stk_emplacements set nb_travees=7 where nb_travees is null and nom ~ '7 travées';
update public.stk_emplacements set nb_travees=3 where nb_travees is null and nom ~ '3 niveaux × 3 palettes';
-- Changer une pièce d'emplacement dans le même magasin (0 = sans emplacement) : le total du magasin ne change pas,
-- donc aucun mouvement de stock n'est créé (l'action est tracée dans stk_audit par le serveur).
create or replace function public.stk_ranger(p_piece bigint, p_magasin bigint, p_depuis bigint, p_vers bigint, p_quantite numeric)
returns numeric language plpgsql security definer set search_path=public as $$
declare dispo numeric;
begin
  if p_quantite is null or p_quantite<=0 or p_depuis=p_vers then raise exception 'operation_invalide'; end if;
  if not exists(select 1 from public.stk_emplacements where id=p_vers and magasin_id=p_magasin) then raise exception 'emplacement_invalide'; end if;
  perform pg_advisory_xact_lock(p_piece::int, p_magasin::int);
  select qte_physique into dispo from public.stk_soldes where piece_id=p_piece and magasin_id=p_magasin and emplacement_id=p_depuis;
  if coalesce(dispo,0)<p_quantite then raise exception 'rangement_insuffisant'; end if;
  insert into public.stk_soldes(piece_id,magasin_id,emplacement_id) values(p_piece,p_magasin,p_vers) on conflict do nothing;
  update public.stk_soldes set qte_physique=qte_physique-p_quantite, modifie_le=now() where piece_id=p_piece and magasin_id=p_magasin and emplacement_id=p_depuis;
  update public.stk_soldes set qte_physique=qte_physique+p_quantite, modifie_le=now() where piece_id=p_piece and magasin_id=p_magasin and emplacement_id=p_vers;
  return p_quantite;
end $$;
revoke all on function public.stk_ranger(bigint,bigint,bigint,bigint,numeric) from public, anon, authenticated;
grant execute on function public.stk_ranger(bigint,bigint,bigint,bigint,numeric) to service_role;
