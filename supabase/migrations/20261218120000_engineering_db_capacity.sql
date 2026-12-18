-- Centre de contrôle : indicateurs de capacité réelle Supabase (lecture seule, additif).
-- Appliquée dans Supabase le 18 déc 2026 (migration engineering_db_capacity_rpc).
create or replace function public.engineering_db_capacity()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'postgres_version', current_setting('server_version'),
    'started_at', pg_postmaster_start_time(),
    'max_connections', current_setting('max_connections')::int,
    'connections', (select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where state = 'active'),
        'idle', count(*) filter (where state like 'idle%'))
      from pg_stat_activity where datname = current_database()),
    'cache_hit_ratio', (select round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2)
      from pg_stat_database where datname = current_database()),
    'tables_count', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'),
    'rows_total', (select coalesce(sum(n_live_tup), 0) from pg_stat_user_tables where schemaname = 'public'),
    'tables', (select coalesce(jsonb_agg(t order by t.bytes desc), '[]'::jsonb) from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes, coalesce(s.n_live_tup, 0) as rows
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        left join pg_stat_user_tables s on s.relid = c.oid
        where n.nspname = 'public' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc limit 12) t),
    'storage_bytes', (select coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0) from storage.objects o),
    'storage_objects', (select count(*) from storage.objects),
    'storage_buckets', (select count(*) from storage.buckets),
    'auth_users', (select count(*) from auth.users)
  );
$$;
revoke all on function public.engineering_db_capacity() from public, anon, authenticated;
grant execute on function public.engineering_db_capacity() to service_role;
