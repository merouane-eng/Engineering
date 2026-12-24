// Accès direct à la base Postgres Neon (pilote HTTP @neondatabase/serverless), derrière la même
// interface que les appels REST Supabase : supabaseRequest(table,{method,query,body,prefer}).
// Activé seulement si NEON_DATABASE_URL est définie (voir server.js) ; sinon l'app reste sur Supabase.
import {neon} from "@neondatabase/serverless";
import {buildQuery} from "./postgrestSql.js";

const META_SQL=`
SELECT json_build_object(
  'pk',(SELECT coalesce(json_object_agg(c.relname,(SELECT json_agg(a.attname ORDER BY k.n) FROM unnest(con.conkey) WITH ORDINALITY k(att,n)
          JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.att)),'{}'::json)
        FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid
        WHERE con.contype='p' AND c.relnamespace='public'::regnamespace),
  'fk',(SELECT coalesce(json_agg(json_build_object('child',ch.relname,'parent',pa.relname,
          'from',(SELECT json_agg(a.attname ORDER BY k.n) FROM unnest(con.conkey) WITH ORDINALITY k(att,n) JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.att),
          'to',(SELECT json_agg(a.attname ORDER BY k.n) FROM unnest(con.confkey) WITH ORDINALITY k(att,n) JOIN pg_attribute a ON a.attrelid=con.confrelid AND a.attnum=k.att))),'[]'::json)
        FROM pg_constraint con JOIN pg_class ch ON ch.oid=con.conrelid JOIN pg_class pa ON pa.oid=con.confrelid
        WHERE con.contype='f' AND ch.relnamespace='public'::regnamespace),
  'fn',(SELECT coalesce(json_object_agg(p.proname,json_build_object(
          'returnsSet',p.proretset,
          'composite',t.typtype='c' OR t.oid='record'::regtype,
          'args',(SELECT coalesce(json_object_agg(n.name,format_type(n.typ,NULL)),'{}'::json)
                  FROM unnest(p.proargnames[1:p.pronargs],p.proargtypes::oid[]) n(name,typ)))),'{}'::json)
        FROM pg_proc p JOIN pg_type t ON t.oid=p.prorettype
        WHERE p.pronamespace='public'::regnamespace AND p.prokind='f')
) AS meta`;

export function makeMeta(raw){
  const fks=raw.fk||[];
  return {
    primaryKey:table=>raw.pk?.[table]||null,
    foreignKey:(child,parent)=>fks.find(f=>f.child===child&&f.parent===parent)||null,
    func:name=>raw.fn?.[name]||null
  };
}

// Erreurs au format PostgREST (code + message) : le reste du serveur teste « 23505 »,
// « duplicate », « PGRST205 » (table absente) ou « PGRST202 » (fonction absente).
function postgrestError(error){
  const code={"42P01":"PGRST205","42883":"PGRST202"}[error?.code]||error?.code||"NEON";
  return new Error(JSON.stringify({code,message:String(error?.message||error),details:error?.detail||null,hint:error?.hint||null}));
}

export function createNeonDatabase(url,{sqlFactory=neon}={}){
  const sql=sqlFactory(url);
  let metaPromise=null;
  const meta=()=>metaPromise||(metaPromise=sql.query(META_SQL,[]).then(rows=>makeMeta(rows[0].meta)).catch(e=>{metaPromise=null;throw e;}));
  return {
    async request(table,method,options={}){
      let built;
      try{
        built=buildQuery(table,method,options.query,options.body,options.prefer,await meta());
      }catch(e){throw e.code?e:postgrestError(e);}
      if(!built.text)return built.mode==="empty"?[]:null;
      try{
        const rows=await sql.query(built.text,built.values);
        return built.mode==="none"?null:(rows[0]?.r??null);
      }catch(e){throw postgrestError(e);}
    },
    // Requête SQL brute, réservée aux opérations d'administration (copie des données).
    raw:(text,values=[])=>sql.query(text,values),
    resetMeta(){metaPromise=null;}
  };
}
