-- Manuels techniques du module IA : ajouts uniquement, aucune table ni fonction existante modifiée.
-- Fichiers PDF : bucket privé « manuels » (URL signées de courte durée). Accès par le serveur seulement.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('manuels','manuels',false,52428800,array['application/pdf']) on conflict (id) do nothing;

create table if not exists public.ai_manuels (
  id bigint generated always as identity primary key,
  titre text not null,
  marque text, modele text, langue text,
  nom_fichier text not null,
  taille bigint not null check (taille > 0),
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),  -- un même fichier n'est stocké qu'une fois
  storage_path text not null unique,
  pages int not null default 0,
  pages_texte int not null default 0,                             -- 0 = document scanné, non lisible par l'IA
  statut text not null default 'envoi' check (statut in ('envoi','pret')),
  archive boolean not null default false,
  ajoute_par_id uuid, ajoute_par text,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
-- Un manuel sert à plusieurs machines, une machine peut avoir plusieurs manuels.
create table if not exists public.ai_manuels_machines (
  manuel_id bigint not null references public.ai_manuels(id) on delete cascade,
  machine_tag text not null,
  lie_par text,
  cree_le timestamptz not null default now(),
  primary key (manuel_id, machine_tag)
);
create index if not exists ai_manuels_machines_tag_idx on public.ai_manuels_machines (machine_tag);

-- Texte des pages : schéma privé, donc hors API et hors sauvegarde de nuit (il se relit depuis le PDF).
create table if not exists engineering_private.manuels_pages (
  manuel_id bigint not null references public.ai_manuels(id) on delete cascade,
  page int not null check (page > 0),
  texte text not null,
  sommaire boolean generated always as (texte ~ '(\. ?){15,}') stored,
  recherche tsvector generated always as (to_tsvector('simple'::regconfig,
    regexp_replace(translate(lower(texte),'àâäáãçéèêëíîïìñóôöòõúûüùýÿ','aaaaaceeeeiiiinooooouuuuyy'),'[^a-z0-9]+',' ','g'))) stored,
  primary key (manuel_id, page)
);
create index if not exists manuels_pages_recherche_idx on engineering_private.manuels_pages using gin (recherche);

alter table public.ai_manuels enable row level security;
alter table public.ai_manuels_machines enable row level security;
alter table engineering_private.manuels_pages enable row level security;
revoke all on public.ai_manuels, public.ai_manuels_machines from anon, authenticated;
revoke all on engineering_private.manuels_pages from public, anon, authenticated;
grant select, insert, update, delete on public.ai_manuels, public.ai_manuels_machines to service_role;

create or replace function public.ai_manuels_ecrire_pages(p_manuel bigint, p_pages jsonb)
returns integer language sql security definer set search_path to '' as $$
  with ecrit as (
    insert into engineering_private.manuels_pages (manuel_id, page, texte)
    select p_manuel, (x->>'page')::int, left(x->>'texte', 8000) from jsonb_array_elements(p_pages) x
    where length(trim(coalesce(x->>'texte',''))) > 0
    on conflict (manuel_id, page) do update set texte = excluded.texte
    returning 1)
  select count(*)::int from ecrit;
$$;

-- p_groupes : [{"q":"motor:* | moteur:*","p":2}, …]. Note = somme des poids des groupes présents dans la page ;
-- les pages de dépannage passent devant, les sommaires passent derrière.
create or replace function public.ai_manuels_rechercher(p_machine text, p_groupes jsonb, p_limite int default 5)
returns table (manuel_id bigint, titre text, page int, texte text, note real)
language sql stable security definer set search_path to '' as $$
  with g as (select to_tsquery('simple'::regconfig, x->>'q') q, coalesce((x->>'p')::real,1) p from jsonb_array_elements(p_groupes) x),
  tout as (select string_agg('(' || (x->>'q') || ')', ' | ')::tsquery q from jsonb_array_elements(p_groupes) x),
  pages as (
    select m.id, m.titre, pg.page, pg.texte, pg.recherche, pg.sommaire
    from public.ai_manuels_machines l
    join public.ai_manuels m on m.id = l.manuel_id and not m.archive and m.statut = 'pret'
    join engineering_private.manuels_pages pg on pg.manuel_id = m.id
    where l.machine_tag = p_machine and pg.recherche @@ (select q from tout)),
  notes as (
    select id, titre, page, texte, ((select sum(g.p) from g where recherche @@ g.q)
      + case when recherche @@ 'troubleshoot:* | (trouble <-> shooting) | malfunction:* | remedy | remedies | depannage | (possible <-> cause:*) | (cause <-> probable) | (causes <-> possibles) | (error <-> message:*) | (error <-> code:*)'::tsquery then 1.5 else 0 end
      - case when sommaire then 2 else 0 end
      + least(ts_rank(recherche, (select q from tout), 1), 1))::real note
    from pages)
  select id, titre, page, texte, note from notes order by note desc, page limit least(greatest(p_limite,1),10);
$$;
revoke all on function public.ai_manuels_ecrire_pages(bigint,jsonb), public.ai_manuels_rechercher(text,jsonb,int) from public, anon, authenticated;
grant execute on function public.ai_manuels_ecrire_pages(bigint,jsonb), public.ai_manuels_rechercher(text,jsonb,int) to service_role;
