-- Compteur de modifications par table (public + engineering_private), pour que la copie de nuit vers Neon
-- ne relise que les tables modifiées. Additif, lecture seule, service_role.
create or replace function public.engineering_table_versions()
returns jsonb language sql stable security definer set search_path to '' as $fn$
  select coalesce(jsonb_object_agg(schemaname||'.'||relname, (n_tup_ins + n_tup_upd + n_tup_del)::text||':'||n_live_tup::text), '{}'::jsonb)
  from pg_catalog.pg_stat_user_tables
  where schemaname in ('public','engineering_private');
$fn$;
revoke all on function public.engineering_table_versions() from public, anon, authenticated;
grant execute on function public.engineering_table_versions() to service_role;
