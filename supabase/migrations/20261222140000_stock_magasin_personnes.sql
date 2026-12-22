-- Plusieurs responsables et magasiniers par magasin (additif ; stk_magasins.responsable_id reste pour la production).
create table if not exists public.stk_magasin_personnes (
  magasin_id bigint not null references public.stk_magasins(id) on delete cascade,
  effectif_id uuid not null references public.effectif(id) on delete cascade,
  role text not null check (role in ('responsable','magasinier')),
  ajoute_par text,
  created_at timestamptz not null default now(),
  primary key (magasin_id, effectif_id, role)
);
create index if not exists stk_magasin_personnes_effectif_idx on public.stk_magasin_personnes(effectif_id);
alter table public.stk_magasin_personnes enable row level security;
revoke all on public.stk_magasin_personnes from anon, authenticated;
-- Reprise des responsables existants.
insert into public.stk_magasin_personnes(magasin_id,effectif_id,role,ajoute_par)
select m.id, e.id, 'responsable', 'reprise'
from public.stk_magasins m join public.effectif e on e.id::text = m.responsable_id
on conflict do nothing;
alter table public.stk_magasin_personnes add column if not exists nom text;
update public.stk_magasin_personnes p set nom = m.responsable_nom from public.stk_magasins m where m.id=p.magasin_id and p.nom is null and p.role='responsable';
