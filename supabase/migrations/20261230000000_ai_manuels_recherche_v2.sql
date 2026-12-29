-- Recherche dans les manuels, version 2 (additif : la première fonction reste en place).
-- Les pages du chapitre de dépannage passent devant : les 14 pages qui suivent un titre « Dépannage / Troubleshooting »,
-- même quand elles ne répètent pas ce mot. Les sommaires passent toujours derrière.
create or replace function public.ai_manuels_rechercher_v2(p_machine text, p_groupes jsonb, p_limite int default 5)
returns table (manuel_id bigint, titre text, page int, texte text, note real)
language sql stable security definer set search_path = ''
as $$
  with g as (select to_tsquery('simple'::regconfig, x->>'q') q, coalesce((x->>'p')::real,1) p from jsonb_array_elements(p_groupes) x),
  tout as (select string_agg('(' || (x->>'q') || ')', ' | ')::tsquery q from jsonb_array_elements(p_groupes) x),
  docs as (select m.id, m.titre from public.ai_manuels_machines l join public.ai_manuels m on m.id = l.manuel_id and not m.archive and m.statut = 'pret'
    where l.machine_tag = p_machine),
  chapitres as (select pg.manuel_id, pg.page from docs d join engineering_private.manuels_pages pg on pg.manuel_id = d.id
    where not pg.sommaire and left(pg.texte, 160) ~* '(d[ée]pannage|trouble ?shooting|problem solving|recherche de pannes|error messages|malfunction)'),
  notes as (select d.id, d.titre, pg.page, pg.texte, ((select sum(g.p) from g where pg.recherche @@ g.q)
      + case when exists (select 1 from chapitres c where c.manuel_id = pg.manuel_id and pg.page between c.page and c.page + 14) then 2.5
             when pg.recherche @@ 'troubleshoot:* | (trouble <-> shooting) | malfunction:* | remedy | remedies | (possible <-> cause:*) | (cause <-> probable) | (causes <-> possibles)'::tsquery then 1.5 else 0 end
      - case when pg.sommaire then 3 else 0 end
      + least(ts_rank(pg.recherche, (select q from tout), 1), 1))::real note
    from docs d join engineering_private.manuels_pages pg on pg.manuel_id = d.id
    where pg.recherche @@ (select q from tout))
  select id, titre, page, texte, note from notes order by note desc, page limit least(greatest(p_limite,1),10);
$$;
revoke all on function public.ai_manuels_rechercher_v2(text,jsonb,int) from public, anon, authenticated;
grant execute on function public.ai_manuels_rechercher_v2(text,jsonb,int) to service_role;
