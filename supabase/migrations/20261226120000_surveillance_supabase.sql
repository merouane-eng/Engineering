-- Centre de contrôle : surveillance de la charge et de la sortie de données Supabase.
-- Additif uniquement : une table et deux fonctions nouvelles, réservées à service_role.
create table if not exists public.engineering_sortie_supabase (
  jour date primary key,
  octets bigint not null default 0,
  requetes bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.engineering_sortie_supabase is
  'Octets reçus de Supabase par le serveur de l''application, cumulés par jour (UTC).';
alter table public.engineering_sortie_supabase enable row level security;
revoke all on table public.engineering_sortie_supabase from anon, authenticated;
grant select, insert, update on table public.engineering_sortie_supabase to service_role;

-- Incrément atomique : plusieurs instances Vercel écrivent en parallèle.
create or replace function public.engineering_sortie_ajouter(p_octets bigint, p_requetes bigint)
returns void language sql security invoker set search_path to 'public', 'pg_catalog' as $$
  insert into public.engineering_sortie_supabase as s (jour, octets, requetes)
  values ((now() at time zone 'utc')::date, greatest(p_octets, 0), greatest(p_requetes, 0))
  on conflict (jour) do update
    set octets = s.octets + excluded.octets, requetes = s.requetes + excluded.requetes, updated_at = now();
$$;
revoke all on function public.engineering_sortie_ajouter(bigint, bigint) from public, anon, authenticated;
grant execute on function public.engineering_sortie_ajouter(bigint, bigint) to service_role;

-- Lecture seule : activité en cours et sortie mesurée sur 30 jours glissants.
create or replace function public.engineering_db_health()
returns jsonb language sql stable security definer set search_path to 'public', 'pg_catalog' as $$
  select jsonb_build_object(
    'activity', (select jsonb_build_object(
        'active', count(*) filter (where state = 'active'),
        'longest_seconds', coalesce(round(extract(epoch from max(clock_timestamp() - query_start) filter (where state = 'active'))::numeric, 1), 0),
        'waiting_locks', count(*) filter (where wait_event_type = 'Lock'))
      from pg_stat_activity
      where datname = current_database() and backend_type = 'client backend' and pid <> pg_backend_pid()),
    'egress', (select jsonb_build_object(
        'since', (select min(created_at) from public.engineering_sortie_supabase),
        'bytes_30d', coalesce(sum(octets), 0),
        'requests_30d', coalesce(sum(requetes), 0),
        'bytes_today', coalesce(sum(octets) filter (where jour = (now() at time zone 'utc')::date), 0),
        'bytes_7d', coalesce(sum(octets) filter (where jour > (now() at time zone 'utc')::date - 7), 0))
      from public.engineering_sortie_supabase
      where jour > (now() at time zone 'utc')::date - 30)
  );
$$;
revoke all on function public.engineering_db_health() from public, anon, authenticated;
grant execute on function public.engineering_db_health() to service_role;
