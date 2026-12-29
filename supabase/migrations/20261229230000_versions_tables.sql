-- Version de chaque table (nombre cumulé d'ajouts, modifications et suppressions, tenu par PostgreSQL).
-- Une seule petite lecture dit au serveur si les données ont changé : sinon il réutilise le calcul déjà fait
-- au lieu de relire et recalculer (CPU Vercel, sortie de données Supabase). Lecture seule, additif.
create or replace function public.engineering_db_versions(p_tables text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(relname, n_tup_ins + n_tup_upd + n_tup_del), '{}'::jsonb)
  from pg_catalog.pg_stat_user_tables
  where schemaname = 'public' and relname = any(p_tables);
$$;
revoke all on function public.engineering_db_versions(text[]) from public, anon, authenticated;
grant execute on function public.engineering_db_versions(text[]) to service_role;
