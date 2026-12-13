-- Module Stock intelligent (13 déc 2026, accord de Merouane : nouvelles tables dans public, stock_pro intact).
-- Migration 100 % additive. Accès uniquement par le serveur Engineering (clé serveur) : RLS activé sans policy,
-- droits retirés à anon/authenticated.

create table if not exists public.stk_categories(
  id bigint generated always as identity primary key,
  nom text not null unique,
  parent_id bigint references public.stk_categories(id) on delete set null,
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);

create table if not exists public.stk_unites_mesure(
  code text primary key,
  libelle text not null,
  actif boolean not null default true
);

create table if not exists public.stk_pieces(
  id bigint generated always as identity primary key,
  reference text not null unique,
  designation text not null,
  description text,
  categorie_id bigint references public.stk_categories(id) on delete set null,
  sous_categorie text,
  fabricant text,
  ref_fabricant text,
  modele text,
  unite text not null default 'Pièce',
  numero_serie text,
  image_url text,
  documents jsonb not null default '[]'::jsonb,
  criticite text not null default 'Moyenne' check (criticite in ('Haute','Moyenne','Basse')),
  stock_min numeric not null default 0 check (stock_min>=0),
  stock_max numeric check (stock_max is null or stock_max>=0),
  stock_securite numeric not null default 0 check (stock_securite>=0),
  point_commande numeric not null default 0 check (point_commande>=0),
  actif boolean not null default true,
  piece_id bigint, -- lien éventuel vers public.pieces (référentiel provisoire)
  cree_par text,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index if not exists stk_pieces_categorie_idx on public.stk_pieces(categorie_id);

create table if not exists public.stk_piece_machines(
  id bigint generated always as identity primary key,
  piece_id bigint not null references public.stk_pieces(id) on delete cascade,
  machine_tag text not null,
  quantite_par_machine numeric not null default 1 check (quantite_par_machine>0),
  critique boolean not null default false,
  notes text,
  cree_le timestamptz not null default now(),
  unique(piece_id,machine_tag)
);
create index if not exists stk_piece_machines_tag_idx on public.stk_piece_machines(machine_tag);

create table if not exists public.stk_magasins(
  id bigint generated always as identity primary key,
  code text not null unique,
  nom text not null,
  description text,
  localisation text,
  responsable_id text,
  responsable_nom text,
  statut text not null default 'Actif' check (statut in ('Actif','Inactif')),
  cree_par text,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);

create table if not exists public.stk_magasin_unites(
  magasin_id bigint not null references public.stk_magasins(id) on delete cascade,
  unite text not null,
  primary key(magasin_id,unite)
);
create index if not exists stk_magasin_unites_unite_idx on public.stk_magasin_unites(unite);

create table if not exists public.stk_emplacements(
  id bigint generated always as identity primary key,
  magasin_id bigint not null references public.stk_magasins(id) on delete cascade,
  code text not null,
  nom text,
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  unique(magasin_id,code)
);

-- Soldes : une ligne par pièce / magasin / emplacement (0 = sans emplacement).
create table if not exists public.stk_soldes(
  id bigint generated always as identity primary key,
  piece_id bigint not null references public.stk_pieces(id),
  magasin_id bigint not null references public.stk_magasins(id),
  emplacement_id bigint not null default 0,
  qte_physique numeric not null default 0 check (qte_physique>=0),
  qte_reservee numeric not null default 0 check (qte_reservee>=0),
  modifie_le timestamptz not null default now(),
  unique(piece_id,magasin_id,emplacement_id)
);
create index if not exists stk_soldes_magasin_idx on public.stk_soldes(magasin_id);

-- Demandes de pièces liées aux work orders (pannes).
create table if not exists public.stk_demandes(
  id bigint generated always as identity primary key,
  numero text not null unique,
  panne_id bigint,
  wo text,
  machine_tag text,
  statut text not null default 'En attente' check (statut in ('En attente','Validée','Rejetée','Clôturée','Annulée')),
  demandeur_id text, demandeur_nom text,
  valide_par text, valide_par_nom text, date_validation timestamptz,
  motif_rejet text,
  commentaire text,
  cloture_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists stk_demandes_panne_idx on public.stk_demandes(panne_id);

create table if not exists public.stk_demande_lignes(
  id bigint generated always as identity primary key,
  demande_id bigint not null references public.stk_demandes(id) on delete cascade,
  piece_id bigint not null references public.stk_pieces(id),
  magasin_id bigint references public.stk_magasins(id),
  qte_demandee numeric not null check (qte_demandee>0),
  qte_reservee numeric not null default 0 check (qte_reservee>=0), -- réservé encore en cours
  qte_sortie numeric not null default 0 check (qte_sortie>=0),
  qte_liberee numeric not null default 0 check (qte_liberee>=0)
);
create index if not exists stk_demande_lignes_demande_idx on public.stk_demande_lignes(demande_id);

create table if not exists public.stk_transferts(
  id bigint generated always as identity primary key,
  numero text not null unique,
  source_magasin_id bigint not null references public.stk_magasins(id),
  dest_magasin_id bigint not null references public.stk_magasins(id),
  statut text not null default 'Brouillon' check (statut in ('Brouillon','En attente de validation','Approuvé','En transit','Partiellement reçu','Reçu','Annulé')),
  demandeur_id text, demandeur_nom text,
  valideur_id text, valideur_nom text, date_validation timestamptz,
  expedie_par text, date_expedition timestamptz,
  recu_par text, date_reception timestamptz,
  notes text,
  cree_le timestamptz not null default now(),
  check (source_magasin_id<>dest_magasin_id)
);

create table if not exists public.stk_transfert_lignes(
  id bigint generated always as identity primary key,
  transfert_id bigint not null references public.stk_transferts(id) on delete cascade,
  piece_id bigint not null references public.stk_pieces(id),
  qte_demandee numeric not null check (qte_demandee>0),
  qte_expediee numeric not null default 0 check (qte_expediee>=0),
  qte_recue numeric not null default 0 check (qte_recue>=0),
  ecart_motif text
);
create index if not exists stk_transfert_lignes_t_idx on public.stk_transfert_lignes(transfert_id);

create table if not exists public.stk_inventaires(
  id bigint generated always as identity primary key,
  numero text not null unique,
  magasin_id bigint not null references public.stk_magasins(id),
  emplacement_id bigint,
  categorie_id bigint,
  piece_id bigint,
  statut text not null default 'Brouillon' check (statut in ('Brouillon','En cours','En attente de validation','Validé','Clôturé','Annulé')),
  responsable_id text, responsable_nom text,
  valide_par text, valide_par_nom text, date_validation timestamptz,
  notes text,
  cree_le timestamptz not null default now(),
  cloture_le timestamptz
);

create table if not exists public.stk_inventaire_lignes(
  id bigint generated always as identity primary key,
  inventaire_id bigint not null references public.stk_inventaires(id) on delete cascade,
  piece_id bigint not null references public.stk_pieces(id),
  emplacement_id bigint not null default 0,
  qte_theorique numeric not null default 0,
  qte_comptee numeric check (qte_comptee is null or qte_comptee>=0),
  motif text,
  unique(inventaire_id,piece_id,emplacement_id)
);

-- Journal des mouvements (seule façon de faire varier un solde).
create table if not exists public.stk_mouvements(
  id bigint generated always as identity primary key,
  reference text not null,
  type text not null check (type in ('INITIAL','ENTREE','SORTIE','RETOUR','AJUSTEMENT','TRANSFERT_SORTIE','TRANSFERT_ENTREE','CONSO_WO','CONSO_PM','RESERVATION','LIBERATION')),
  piece_id bigint not null references public.stk_pieces(id),
  magasin_id bigint not null references public.stk_magasins(id),
  emplacement_id bigint not null default 0,
  quantite numeric not null,            -- variation du stock physique (signée)
  variation_reservee numeric not null default 0,
  solde_apres numeric,
  machine_tag text,
  panne_id bigint, wo text,
  pm_programmee_id bigint, pm_realisee_id bigint,
  demande_id bigint, demande_ligne_id bigint,
  transfert_id bigint, transfert_ligne_id bigint,
  inventaire_id bigint,
  motif text,
  utilisateur_id text, utilisateur_nom text,
  cle text,
  cree_le timestamptz not null default now()
);
create index if not exists stk_mouvements_piece_idx on public.stk_mouvements(piece_id,cree_le desc);
create index if not exists stk_mouvements_date_idx on public.stk_mouvements(cree_le desc);
create index if not exists stk_mouvements_machine_idx on public.stk_mouvements(machine_tag);

-- Clés d'idempotence : une opération déjà appliquée n'est jamais rejouée.
create table if not exists public.stk_cles(
  cle text primary key,
  cree_le timestamptz not null default now()
);

create table if not exists public.stk_parametres(
  cle text primary key,
  valeur jsonb not null,
  modifie_par text,
  modifie_le timestamptz not null default now()
);

create table if not exists public.stk_audit(
  id bigint generated always as identity primary key,
  action text not null,
  entite text,
  entite_id text,
  utilisateur_id text, utilisateur_nom text,
  details jsonb,
  cree_le timestamptz not null default now()
);
create index if not exists stk_audit_date_idx on public.stk_audit(cree_le desc);

-- Vue des disponibilités par pièce et magasin.
create or replace view public.stk_v_disponible with (security_invoker=true) as
select s.piece_id, s.magasin_id,
  sum(s.qte_physique) as qte_physique,
  sum(s.qte_reservee) as qte_reservee,
  sum(s.qte_physique)-sum(s.qte_reservee) as qte_disponible
from public.stk_soldes s group by s.piece_id, s.magasin_id;

-- Applique un lot d'opérations de stock dans une seule transaction.
-- p_transition (facultatif) : {"table":"stk_transferts|stk_demandes|stk_inventaires","id":1,"de":["..."],"vers":"..."}
-- Chaque opération : type, piece_id, magasin_id, emplacement_id?, quantite (>0), cle?, motif?, liens (machine_tag, panne_id, wo,
-- pm_programmee_id, pm_realisee_id, demande_id, demande_ligne_id, transfert_id, transfert_ligne_id, inventaire_id),
-- mode "max" pour RESERVATION (réserve ce qui est disponible), sens "+"/"-" pour AJUSTEMENT.
create or replace function public.stk_appliquer(p_ops jsonb, p_utilisateur jsonb default '{}'::jsonb, p_transition jsonb default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  op jsonb; res jsonb:='[]'::jsonb; t text; q numeric; piece bigint; mag bigint; emp bigint; k text; nref text;
  delta numeric; dres numeric; dispo numeric; phys numeric; resv numeric; r record; reste numeric; part numeric; n int:=0;
begin
  if p_transition is not null then
    if p_transition->>'table' not in ('stk_transferts','stk_demandes','stk_inventaires') then raise exception 'transition_invalide'; end if;
    execute format('update public.%I set statut=$1 where id=$2 and statut = any($3)', p_transition->>'table')
      using p_transition->>'vers', (p_transition->>'id')::bigint,
            array(select jsonb_array_elements_text(p_transition->'de'));
    get diagnostics n = row_count;
    if n=0 then raise exception 'transition_refusee'; end if;
  end if;

  for op in select * from jsonb_array_elements(coalesce(p_ops,'[]'::jsonb)) loop
    t:=op->>'type'; q:=(op->>'quantite')::numeric; piece:=(op->>'piece_id')::bigint; mag:=(op->>'magasin_id')::bigint;
    emp:=coalesce((op->>'emplacement_id')::bigint,0); k:=nullif(op->>'cle','');
    if q is null or q<0 or piece is null or mag is null then raise exception 'operation_invalide'; end if;
    if k is not null then
      insert into public.stk_cles(cle) values(k) on conflict do nothing;
      if not found then res:=res||jsonb_build_object('cle',k,'statut','deja_applique'); continue; end if;
    end if;
    if q=0 then continue; end if;
    -- verrou sur toutes les lignes de la pièce dans ce magasin
    perform pg_advisory_xact_lock(piece::int, mag::int);
    insert into public.stk_soldes(piece_id,magasin_id,emplacement_id) values(piece,mag,emp) on conflict do nothing;
    select coalesce(sum(qte_physique),0), coalesce(sum(qte_reservee),0) into phys,resv from public.stk_soldes where piece_id=piece and magasin_id=mag;
    dispo:=phys-resv;
    nref:=coalesce(nullif(op->>'reference',''), t||'-'||to_char(now(),'YYMMDDHH24MISS')||'-'||(floor(random()*9000)+1000)::int);
    delta:=0; dres:=0;
    if t in ('INITIAL','ENTREE','RETOUR','TRANSFERT_ENTREE') or (t='AJUSTEMENT' and coalesce(op->>'sens','+')='+') then
      delta:=q;
    elsif t in ('SORTIE','TRANSFERT_SORTIE','CONSO_PM') or (t='AJUSTEMENT' and op->>'sens'='-') then
      if q>dispo then raise exception 'stock_insuffisant:%:%:%', piece, mag, dispo; end if;
      delta:=-q;
    elsif t='CONSO_WO' then
      -- consomme d'abord la quantité réservée pour la ligne de demande
      dres:=-least(q, coalesce((select qte_reservee from public.stk_demande_lignes where id=(op->>'demande_ligne_id')::bigint),0));
      if q+dres>dispo then raise exception 'stock_insuffisant:%:%:%', piece, mag, dispo; end if;
      delta:=-q;
    elsif t='RESERVATION' then
      if coalesce(op->>'mode','')='max' then q:=least(q,greatest(dispo,0)); end if;
      if q>dispo then raise exception 'stock_insuffisant:%:%:%', piece, mag, dispo; end if;
      dres:=q;
    elsif t='LIBERATION' then
      dres:=-least(q,resv);
    else raise exception 'type_invalide:%', t; end if;
    if t='RESERVATION' and q=0 then res:=res||jsonb_build_object('cle',k,'statut','ok','type',t,'piece_id',piece,'magasin_id',mag,'quantite',0); continue; end if;

    if delta<0 then
      -- prélève d'abord sur l'emplacement demandé, puis sur les autres
      reste:=-delta;
      for r in select id, qte_physique from public.stk_soldes where piece_id=piece and magasin_id=mag and qte_physique>0
               order by (emplacement_id=emp) desc, qte_physique desc loop
        exit when reste<=0;
        part:=least(reste,r.qte_physique);
        update public.stk_soldes set qte_physique=qte_physique-part, modifie_le=now() where id=r.id;
        reste:=reste-part;
      end loop;
      if reste>0 then raise exception 'stock_insuffisant:%:%:%', piece, mag, dispo; end if;
    elsif delta>0 then
      update public.stk_soldes set qte_physique=qte_physique+delta, modifie_le=now() where piece_id=piece and magasin_id=mag and emplacement_id=emp;
    end if;
    if dres<>0 then
      -- la réservation est portée par la ligne sans emplacement
      insert into public.stk_soldes(piece_id,magasin_id,emplacement_id) values(piece,mag,0) on conflict do nothing;
      if dres<0 then
        reste:=-dres;
        for r in select id, qte_reservee from public.stk_soldes where piece_id=piece and magasin_id=mag and qte_reservee>0 order by (emplacement_id=0) desc loop
          exit when reste<=0; part:=least(reste,r.qte_reservee);
          update public.stk_soldes set qte_reservee=qte_reservee-part, modifie_le=now() where id=r.id; reste:=reste-part;
        end loop;
      else
        update public.stk_soldes set qte_reservee=qte_reservee+dres, modifie_le=now() where piece_id=piece and magasin_id=mag and emplacement_id=0;
      end if;
    end if;
    select coalesce(sum(qte_physique),0), coalesce(sum(qte_reservee),0) into phys,resv from public.stk_soldes where piece_id=piece and magasin_id=mag;
    if resv>phys then raise exception 'stock_insuffisant:%:%:%', piece, mag, phys-resv+dres; end if;

    -- mise à jour des lignes liées
    if op ? 'demande_ligne_id' then
      if t='RESERVATION' then update public.stk_demande_lignes set qte_reservee=qte_reservee+dres, magasin_id=mag where id=(op->>'demande_ligne_id')::bigint;
      elsif t='LIBERATION' then update public.stk_demande_lignes set qte_reservee=greatest(qte_reservee+dres,0), qte_liberee=qte_liberee-dres where id=(op->>'demande_ligne_id')::bigint;
      elsif t='CONSO_WO' then update public.stk_demande_lignes set qte_reservee=greatest(qte_reservee+dres,0), qte_sortie=qte_sortie+q, magasin_id=mag where id=(op->>'demande_ligne_id')::bigint;
      end if;
    end if;
    if op ? 'transfert_ligne_id' then
      if t='TRANSFERT_SORTIE' then update public.stk_transfert_lignes set qte_expediee=qte_expediee+q where id=(op->>'transfert_ligne_id')::bigint;
      elsif t='TRANSFERT_ENTREE' then update public.stk_transfert_lignes set qte_recue=qte_recue+q where id=(op->>'transfert_ligne_id')::bigint;
      end if;
    end if;

    insert into public.stk_mouvements(reference,type,piece_id,magasin_id,emplacement_id,quantite,variation_reservee,solde_apres,
      machine_tag,panne_id,wo,pm_programmee_id,pm_realisee_id,demande_id,demande_ligne_id,transfert_id,transfert_ligne_id,inventaire_id,
      motif,utilisateur_id,utilisateur_nom,cle)
    values(nref,t,piece,mag,emp,delta,dres,phys,
      nullif(op->>'machine_tag',''),(op->>'panne_id')::bigint,nullif(op->>'wo',''),(op->>'pm_programmee_id')::bigint,(op->>'pm_realisee_id')::bigint,
      (op->>'demande_id')::bigint,(op->>'demande_ligne_id')::bigint,(op->>'transfert_id')::bigint,(op->>'transfert_ligne_id')::bigint,(op->>'inventaire_id')::bigint,
      nullif(op->>'motif',''),p_utilisateur->>'id',p_utilisateur->>'nom',k);
    res:=res||jsonb_build_object('cle',k,'statut','ok','type',t,'piece_id',piece,'magasin_id',mag,'quantite',case when t in ('RESERVATION','LIBERATION') then abs(dres) else q end,'solde',phys,'disponible',phys-resv);
  end loop;
  return res;
end $$;

-- Sécurité : RLS activé sans policy, aucun accès anon/authenticated.
do $$ declare t text; begin
  foreach t in array array['stk_categories','stk_unites_mesure','stk_pieces','stk_piece_machines','stk_magasins','stk_magasin_unites',
    'stk_emplacements','stk_soldes','stk_demandes','stk_demande_lignes','stk_transferts','stk_transfert_lignes','stk_inventaires',
    'stk_inventaire_lignes','stk_mouvements','stk_cles','stk_parametres','stk_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on public.stk_v_disponible from anon, authenticated;
revoke all on function public.stk_appliquer(jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.stk_appliquer(jsonb,jsonb,jsonb) to service_role;

-- Données de référence initiales (aucun magasin n'est créé).
insert into public.stk_categories(nom) values ('Mécanique'),('Électrique'),('Pneumatique'),('Hydraulique'),('Automatisme'),
  ('Instrumentation'),('HVAC'),('Utilités'),('Lubrifiants'),('Consommables') on conflict (nom) do nothing;
insert into public.stk_unites_mesure(code,libelle) values ('Pièce','Pièce'),('Mètre','Mètre'),('Litre','Litre'),('Kg','Kilogramme'),('Kit','Set / Kit')
  on conflict (code) do nothing;
