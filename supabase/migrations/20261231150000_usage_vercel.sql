-- Centre de contrôle : consommation Vercel mesurée par le serveur de l'application.
-- Additif uniquement : une table et deux fonctions nouvelles, réservées à service_role.
create table if not exists public.engineering_usage_vercel (
  jour date not null,
  environnement text not null,
  cpu_ms bigint not null default 0,
  appels bigint not null default 0,
  memoire_mo_ms bigint not null default 0,
  octets bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (jour, environnement)
);
comment on table public.engineering_usage_vercel is
  'CPU, appels, mémoire × durée et octets des fonctions Vercel, cumulés par jour (UTC).';
alter table public.engineering_usage_vercel enable row level security;
revoke all on table public.engineering_usage_vercel from anon, authenticated;
grant select, insert, update on table public.engineering_usage_vercel to service_role;

-- Incrément atomique : plusieurs instances Vercel écrivent en parallèle.
create or replace function public.engineering_usage_vercel_ajouter(p_env text, p_cpu_ms bigint, p_appels bigint, p_memoire_mo_ms bigint, p_octets bigint)
returns void language sql security invoker set search_path to 'public', 'pg_catalog' as $$
  insert into public.engineering_usage_vercel as u (jour, environnement, cpu_ms, appels, memoire_mo_ms, octets)
  values ((now() at time zone 'utc')::date, left(p_env, 20), greatest(p_cpu_ms, 0), greatest(p_appels, 0), greatest(p_memoire_mo_ms, 0), greatest(p_octets, 0))
  on conflict (jour, environnement) do update set
    cpu_ms = u.cpu_ms + excluded.cpu_ms, appels = u.appels + excluded.appels,
    memoire_mo_ms = u.memoire_mo_ms + excluded.memoire_mo_ms, octets = u.octets + excluded.octets, updated_at = now();
$$;
revoke all on function public.engineering_usage_vercel_ajouter(text, bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.engineering_usage_vercel_ajouter(text, bigint, bigint, bigint, bigint) to service_role;

-- Lecture : cumul par jour sur 30 jours glissants, test et production ensemble (le quota est commun).
create or replace function public.engineering_usage_vercel_lire()
returns jsonb language sql stable security invoker set search_path to 'public', 'pg_catalog' as $$
  select jsonb_build_object(
    'since', (select min(created_at) from public.engineering_usage_vercel),
    'today', (now() at time zone 'utc')::date,
    'days', coalesce((select jsonb_agg(to_jsonb(d) order by d.jour) from (
      select jour, sum(cpu_ms)::bigint cpu_ms, sum(appels)::bigint appels, sum(memoire_mo_ms)::bigint memoire_mo_ms, sum(octets)::bigint octets
      from public.engineering_usage_vercel where jour > (now() at time zone 'utc')::date - 30 group by jour) d), '[]'::jsonb));
$$;
revoke all on function public.engineering_usage_vercel_lire() from public, anon, authenticated;
grant execute on function public.engineering_usage_vercel_lire() to service_role;
