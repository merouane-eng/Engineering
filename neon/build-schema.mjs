// Régénère server/neonSchema.js et neon/schema.sql à partir de la structure Supabase.
// Usage : node neon/build-schema.mjs <fichier JSON>, où le fichier contient le résultat de
// neon/extract-ddl.sql exécuté sur Supabase (objet { seqs, tables, cons, idx, fns, views, trg, own }).
import fs from "fs";

const input=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const d=input.ddl||input;
const strip=x=>x.trim().replace(/;$/,"");
// Fonctions propres à Supabase, non recopiées dans Neon.
const SKIP=/FUNCTION public\.(rls_auto_enable|engineering_export_private(_page)?|tmp_import_\w+)\(/;
const NEON_CAPACITY=`CREATE OR REPLACE FUNCTION public.engineering_db_capacity()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_catalog'
AS $function$
  select jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'postgres_version', current_setting('server_version'),
    'started_at', pg_postmaster_start_time(),
    'max_connections', current_setting('max_connections')::int,
    'connections', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where state = 'active'),
        'idle', count(*) filter (where state like 'idle%')) from pg_stat_activity where datname = current_database()),
    'cache_hit_ratio', (select round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2)
      from pg_stat_database where datname = current_database()),
    'tables_count', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'),
    'rows_total', (select coalesce(sum(n_live_tup), 0) from pg_stat_user_tables where schemaname = 'public'),
    'tables', (select coalesce(jsonb_agg(t order by t.bytes desc), '[]'::jsonb) from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes, coalesce(s.n_live_tup, 0) as rows
        from pg_class c join pg_namespace n on n.oid = c.relnamespace left join pg_stat_user_tables s on s.relid = c.oid
        where n.nspname = 'public' and c.relkind = 'r' order by pg_total_relation_size(c.oid) desc limit 12) t),
    -- Neon : pas de schémas storage/auth (les fichiers joints restent sur Supabase).
    'storage_bytes', 0, 'storage_objects', 0, 'storage_buckets', 0, 'auth_users', 0)
$function$`;
const PASSWORDS=[String.raw`CREATE OR REPLACE FUNCTION public.gmao_verifier_mots_de_passe(p_hash text, p_candidats text[])
 RETURNS boolean[] LANGUAGE sql STABLE SET search_path TO 'public', 'extensions'
AS $function$
  -- Hachages bcryptjs ($2a$ ou $2b$, même algorithme) vérifiés par pgcrypto, qui lit le préfixe $2a$.
  SELECT coalesce(array_agg(p_hash ~ '^\$2[aby]\$' AND extensions.crypt(c, '$2a$' || substr(p_hash, 5)) = '$2a$' || substr(p_hash, 5) ORDER BY n), '{}')
  FROM unnest(p_candidats) WITH ORDINALITY u(c, n)
$function$`,String.raw`CREATE OR REPLACE FUNCTION public.gmao_hacher_mot_de_passe(p_mot text, p_cout integer DEFAULT 10)
 RETURNS text LANGUAGE sql VOLATILE SET search_path TO 'public', 'extensions'
AS $function$
  SELECT extensions.crypt(p_mot, extensions.gen_salt('bf', least(greatest(coalesce(p_cout, 10), 4), 12)))
$function$`];
const fns=(d.fns||[]).filter(f=>!SKIP.test(f)).map(f=>/FUNCTION public\.engineering_db_capacity\(/.test(f)?NEON_CAPACITY:f);
const fk=(d.cons||[]).filter(c=>/ FOREIGN KEY /.test(c)),other=(d.cons||[]).filter(c=>!/ FOREIGN KEY /.test(c));
const head=["CREATE SCHEMA IF NOT EXISTS extensions","CREATE SCHEMA IF NOT EXISTS engineering_private",
  "CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions",'CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA extensions',
  "CREATE EXTENSION IF NOT EXISTS pg_stat_statements SCHEMA extensions"];
const before=[...head,...[...(d.seqs||[]),...(d.tables||[]),...(d.own||[]),...other,...(d.idx||[]),...fns,...(d.views||[])].map(strip),...PASSWORDS];
const after=[...fk,...(d.trg||[])].map(strip);
const stamp=new Date().toISOString().slice(0,10);
fs.writeFileSync("server/neonSchema.js",`// Structure de la base SOPHAL GMAO pour Neon, extraite de Supabase le ${stamp} (schémas public et
// engineering_private). « before » : avant la copie des données ; « after » : clés étrangères et
// déclencheurs, ajoutés après la copie (un déclencheur ne doit pas modifier les lignes copiées).
// Généré par neon/build-schema.mjs : ne pas modifier à la main.
export const NEON_SCHEMA_BEFORE=${JSON.stringify(before,null,0)};
export const NEON_SCHEMA_AFTER=${JSON.stringify(after,null,0)};
`);
fs.writeFileSync("neon/schema.sql","-- Copie lisible de server/neonSchema.js (structure Neon).\nSET search_path = public, extensions;\n"+[...before,...after].join(";\n\n")+";\n");
console.log("avant",before.length,"après",after.length,"tables",(d.tables||[]).length,"fonctions",fns.length);
