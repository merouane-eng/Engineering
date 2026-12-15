-- Stock intelligent v2 (15 déc 2026) : kits de pièces PM, réservations PM, demandes typées WO/PM.
-- Migration 100 % additive (base partagée test/prod) : une table nouvelle, des colonnes nullables ou avec défaut.

-- Kit de pièces prévu pour une PM : par machine, et éventuellement par fréquence (null = toutes les fréquences).
create table if not exists public.stk_kits_pm(
  id bigint generated always as identity primary key,
  machine_tag text not null,
  frequence text,
  piece_id bigint not null references public.stk_pieces(id) on delete cascade,
  quantite numeric not null default 1 check (quantite>0),
  notes text,
  cree_par text,
  cree_le timestamptz not null default now()
);
create unique index if not exists stk_kits_pm_uniq on public.stk_kits_pm(machine_tag, coalesce(frequence,''), piece_id);
create index if not exists stk_kits_pm_machine_idx on public.stk_kits_pm(machine_tag);

-- Une demande peut désormais venir d'un WO (panne) ou d'une PM planifiée (réservation du kit avant intervention).
alter table public.stk_demandes add column if not exists origine text not null default 'WO';
alter table public.stk_demandes add column if not exists pm_programmee_id bigint;
alter table public.stk_demandes add column if not exists date_besoin date;
alter table public.stk_demandes add column if not exists priorite text not null default 'Normale';
do $$ begin
  if not exists (select 1 from pg_constraint where conname='stk_demandes_origine_check') then
    alter table public.stk_demandes add constraint stk_demandes_origine_check check (origine in ('WO','PM'));
  end if;
  if not exists (select 1 from pg_constraint where conname='stk_demandes_priorite_check') then
    alter table public.stk_demandes add constraint stk_demandes_priorite_check check (priorite in ('Urgente','Normale','Basse'));
  end if;
end $$;
create index if not exists stk_demandes_pm_idx on public.stk_demandes(pm_programmee_id);
create index if not exists stk_mouvements_pm_idx on public.stk_mouvements(pm_programmee_id);
create index if not exists stk_mouvements_panne_idx on public.stk_mouvements(panne_id);

alter table public.stk_kits_pm enable row level security;
revoke all on public.stk_kits_pm from anon, authenticated;

-- Paramètres d'analyse par défaut (modifiables dans Stock › Paramètres).
insert into public.stk_parametres(cle,valeur) values
  ('analyse','{"horizon_pm_jours":30,"reservation_pm_jours":7,"couverture_cible_jours":60,"jours_dormant":180}'::jsonb)
on conflict (cle) do nothing;
