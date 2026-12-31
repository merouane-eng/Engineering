// Copie de la base Supabase vers Neon, en trois étapes lancées par un administrateur :
//   structure  → crée les tables, index, fonctions et vues dans Neon (base vide) ;
//   donnees    → vide les tables NEON puis y recopie toutes les lignes lues dans Supabase ;
//   finaliser  → ajoute clés étrangères et déclencheurs, recale les compteurs d'identifiants.
// Supabase n'est que LU (aucune écriture). La copie des données est refusée quand Neon est déjà
// la base active (ENGINEERING_DB_PROVIDER=neon), pour ne jamais écraser des données réelles.
import {NEON_SCHEMA_BEFORE,NEON_SCHEMA_AFTER} from "./neonSchema.js";

const BATCH=200;

async function runAll(neonDb,statements){
  const errors=[];
  for(const text of statements){
    try{await neonDb.raw(text);}
    catch(e){if(!/already exists|multiple primary keys/.test(String(e?.message)))errors.push({sql:text.slice(0,120),error:String(e?.message||e)});}
  }
  return {total:statements.length,erreurs:errors};
}

async function neonTables(neonDb){
  return neonDb.raw(`SELECT n.nspname AS s, c.relname AS t,
      (SELECT json_agg(a.attname ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attgenerated='') AS cols,
      (SELECT json_agg(a.attname ORDER BY k.n) FROM pg_constraint con CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY k(att,n)
         JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.att WHERE con.conrelid=c.oid AND con.contype='p') AS pk
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind='r' AND n.nspname IN ('public','engineering_private') ORDER BY 1,2`);
}

// Lecture complète d'une table Supabase, page par page, dans l'ordre de sa clé primaire.
async function readSupabaseTable(supabaseFetch,table,pk,cols){
  const order=(pk?.length?pk:cols.slice(0,1)).map(c=>c+".asc").join(",");
  const rows=[];
  for(let offset=0;;offset+=1000){
    const page=await supabaseFetch(table,"GET",{query:`?select=*&order=${order}&limit=1000&offset=${offset}`});
    rows.push(...page);
    if(page.length<1000)return rows;
  }
}

// Les tables de engineering_private ne sont pas exposées par l'API REST : lecture page par page
// par la fonction additive public.engineering_export_private_page (service_role seulement).
async function readPrivateTable(supabaseFetch,table){
  const rows=[];
  for(let offset=0;;offset+=200){
    const page=await supabaseFetch("rpc/engineering_export_private_page","POST",{body:{p_table:table,p_offset:offset,p_limit:200}});
    rows.push(...(page||[]));
    if(!page||page.length<200)return rows;
  }
}

async function insertRows(neonDb,schema,table,cols,rows){
  const name=`"${schema}"."${table}"`,list=cols.map(c=>`"${c}"`).join(", ");
  for(let i=0;i<rows.length;i+=BATCH){
    await neonDb.raw(`INSERT INTO ${name} (${list}) OVERRIDING SYSTEM VALUE SELECT ${list} FROM json_populate_recordset(NULL::${name}, $1::json)`,
      [JSON.stringify(rows.slice(i,i+BATCH))]);
  }
}

export async function copyToNeon(step,{neonDb,supabaseFetch,neonActive}){
  if(step==="structure")return runAll(neonDb,NEON_SCHEMA_BEFORE);
  if(step==="finaliser"){
    const result=await runAll(neonDb,NEON_SCHEMA_AFTER);
    // Les compteurs d'identifiants repartent après le plus grand id copié.
    const seqs=await neonDb.raw(`SELECT n.nspname s, c.relname t, a.attname col, pg_get_serial_sequence(format('%I.%I',n.nspname,c.relname),a.attname) seq
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('public','engineering_private') AND c.relkind='r' AND a.attnum>0
        AND pg_get_serial_sequence(format('%I.%I',n.nspname,c.relname),a.attname) IS NOT NULL`);
    for(const r of seqs){
      await neonDb.raw(`SELECT setval($1, coalesce((SELECT max("${r.col}") FROM "${r.s}"."${r.t}"),0)+1, false)`,[r.seq]);
    }
    neonDb.resetMeta();
    return {...result,compteurs:seqs.length};
  }
  if(step!=="donnees")throw new Error("Étape inconnue : "+step);
  if(neonActive)throw new Error("Neon est déjà la base active : copie refusée pour ne pas écraser les données.");
  const tables=await neonTables(neonDb);
  if(!tables.length)throw new Error("Structure absente dans Neon : lancer d'abord l'étape « structure ».");
  // Liens entre tables et déclencheurs retirés pendant la copie (l'ordre des tables n'est pas celui des liens) ;
  // l'étape « finaliser » les recrée. Ne touche que la base Neon.
  const links=await neonDb.raw(`SELECT format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I',conrelid::regclass,conname) x FROM pg_constraint
    WHERE contype='f' AND connamespace IN ('public'::regnamespace,'engineering_private'::regnamespace)
    UNION ALL SELECT format('DROP TRIGGER IF EXISTS %I ON %s',tgname,tgrelid::regclass) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    WHERE NOT t.tgisinternal AND c.relnamespace IN ('public'::regnamespace,'engineering_private'::regnamespace)`);
  for(const {x} of links)await neonDb.raw(x);
  await neonDb.raw("TRUNCATE "+tables.map(t=>`"${t.s}"."${t.t}"`).join(", ")+" RESTART IDENTITY CASCADE");
  const report=[];
  for(const t of tables){
    try{
      const rows=t.s==="engineering_private"
        ?await readPrivateTable(supabaseFetch,t.t)
        :await readSupabaseTable(supabaseFetch,t.t,t.pk,t.cols);
      await insertRows(neonDb,t.s,t.t,t.cols,rows);
      const [{n}]=await neonDb.raw(`SELECT count(*)::int n FROM "${t.s}"."${t.t}"`);
      report.push({table:`${t.s}.${t.t}`,supabase:rows.length,neon:n});
    }catch(e){report.push({table:`${t.s}.${t.t}`,erreur:String(e?.message||e).slice(0,300)});}
  }
  return {tables:report,ecarts:report.filter(r=>r.erreur||r.supabase!==r.neon).length};
}
