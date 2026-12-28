-- Additif : limite d'essais à la connexion et sauvegarde quotidienne. Aucune table existante modifiée.
create table if not exists public.engineering_login_essais (
  cle text primary key,
  compte text,
  echecs integer not null default 0,
  fin timestamptz not null
);
create index if not exists engineering_login_essais_compte_idx on public.engineering_login_essais (compte);
alter table public.engineering_login_essais enable row level security;
revoke all on public.engineering_login_essais from public, anon, authenticated;
grant all on public.engineering_login_essais to service_role;

-- Réserve un essai sur chaque clé, dans l'ordre ; s'arrête à la première limite atteinte.
-- Le compteur est pris AVANT la vérification du mot de passe : des requêtes simultanées ne le contournent pas.
-- p_cles : [{"cle":"…","compte":"…","limite":5,"secondes":900}]. Renvoie le nombre de secondes à attendre (0 = autorisé).
create or replace function public.engineering_login_essai(p_cles jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare c jsonb; r public.engineering_login_essais;
begin
  delete from public.engineering_login_essais where fin < now() - interval '1 day';
  for c in select value from jsonb_array_elements(p_cles) loop
    insert into public.engineering_login_essais as e (cle, compte, echecs, fin)
    values (c->>'cle', c->>'compte', 1, now() + make_interval(secs => (c->>'secondes')::int))
    on conflict (cle) do update set
      echecs = case when e.fin <= now() then 1 else least(e.echecs + 1, (c->>'limite')::int + 1) end,
      fin = case when e.fin <= now() then excluded.fin else e.fin end
    returning * into r;
    if r.echecs > (c->>'limite')::int then
      return greatest(1, ceil(extract(epoch from r.fin - now()))::int);
    end if;
  end loop;
  return 0;
end $$;

-- Connexion réussie : p_effacer remis à zéro, p_rendre diminués de 1. p_compte : déblocage par un administrateur.
create or replace function public.engineering_login_liberer(p_effacer text[] default '{}', p_rendre text[] default '{}', p_compte text default null) returns void
language sql security invoker set search_path = '' as $$
  delete from public.engineering_login_essais where cle = any(p_effacer) or compte = p_compte;
  update public.engineering_login_essais set echecs = greatest(echecs - 1, 0) where cle = any(p_rendre);
$$;

-- Toutes les données de l'application en un seul document, sans mots de passe, secrets ni journaux techniques.
create or replace function public.engineering_sauvegarde_complete() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text; lignes jsonb; resultat jsonb := '{}'::jsonb;
begin
  for t in select tablename::text from pg_catalog.pg_tables where schemaname = 'public'
    and tablename not in ('engineering_login_essais','engineering_presence','engineering_control_events','engineering_sortie_supabase',
      'push_abonnements','notifications_etat','ai_parametres','stk_cles') order by 1 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''password_hash''), ''[]''::jsonb) from public.%I x', t) into lignes;
    resultat := resultat || jsonb_build_object(t, lignes);
  end loop;
  return resultat || jsonb_build_object(
    'engineering_private.ref_listes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from engineering_private.ref_listes x),
    'engineering_private.module_permissions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from engineering_private.module_permissions x));
end $$;

revoke all on function public.engineering_login_essai(jsonb), public.engineering_login_liberer(text[], text[], text), public.engineering_sauvegarde_complete() from public, anon, authenticated;
grant execute on function public.engineering_login_essai(jsonb), public.engineering_login_liberer(text[], text[], text), public.engineering_sauvegarde_complete() to service_role;

insert into storage.buckets (id, name, public) values ('sauvegardes', 'sauvegardes', false) on conflict (id) do nothing;
