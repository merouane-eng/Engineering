// Bascule d'urgence entre Supabase et Neon.
//
// - La base active (supabase | neon) est enregistrée dans Neon, schéma gmao_bascule (jamais dans
//   Supabase : le choix doit rester lisible quand Supabase est bloqué). Chaque instance la relit au
//   plus toutes les 10 s. ENGINEERING_DB_PROVIDER=neon|supabase force la base et désactive le choix.
// - Copie Supabase → Neon (chaque nuit et à la demande) : TOUT est lu dans Supabase d'abord ; Neon
//   n'est vidé puis rempli que si la lecture complète a réussi, pour ne jamais abîmer la copie de
//   secours quand Supabase ne répond pas. Les nouvelles tables, colonnes et fonctions de Supabase
//   sont ajoutées dans Neon (structure lue par public.engineering_export_ddl).
// - Retour sur Supabase : les lignes de Neon sont insérées ou mises à jour dans Supabase
//   (public.engineering_import_rows) ; rien n'est supprimé dans Supabase.
// - Pendant un transfert, les écritures sont refusées quelques instants (lectures possibles).
import {buildNeonSchema} from "./neonSchemaBuild.js";
import {NEON_SCHEMA_BEFORE,NEON_SCHEMA_AFTER} from "./neonSchema.js";

const BATCH=200,IMPORT_BATCH=300,STATE_TTL_MS=10000,LEASE_MS=15*60e3,SCHEMAS=["public","engineering_private"];

const STATE_SQL=[
  "CREATE SCHEMA IF NOT EXISTS gmao_bascule",
  `CREATE TABLE IF NOT EXISTS gmao_bascule.etat (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    base text NOT NULL DEFAULT 'supabase' CHECK (base IN ('supabase','neon')),
    statut text NOT NULL DEFAULT 'normal' CHECK (statut IN ('normal','transfert')),
    statut_depuis timestamptz,
    change_le timestamptz, change_par text,
    derniere_copie timestamptz, copie_ok boolean, copie_par text, copie_rapport jsonb,
    dernier_retour timestamptz, retour_rapport jsonb,
    journal jsonb NOT NULL DEFAULT '[]'::jsonb)`,
  "INSERT INTO gmao_bascule.etat (id) VALUES (true) ON CONFLICT (id) DO NOTHING",
  "ALTER TABLE gmao_bascule.etat ADD COLUMN IF NOT EXISTS copie_versions jsonb",
  "ALTER TABLE gmao_bascule.etat ADD COLUMN IF NOT EXISTS copie_complete_le timestamptz",
  // Exécute une liste d'instructions en un seul aller-retour ; renvoie celles qui ont échoué.
  `CREATE OR REPLACE FUNCTION gmao_bascule.executer(p_sql text[]) RETURNS jsonb LANGUAGE plpgsql AS $f$
  DECLARE q text; errs jsonb := '[]'::jsonb;
  BEGIN
    FOREACH q IN ARRAY p_sql LOOP
      BEGIN EXECUTE q;
      EXCEPTION WHEN OTHERS THEN
        IF SQLERRM !~ 'already exists|multiple primary keys' THEN
          errs := errs || jsonb_build_array(jsonb_build_object('sql', left(q,140), 'erreur', left(SQLERRM,200)));
        END IF;
      END;
    END LOOP;
    RETURN errs;
  END $f$`
];

export class SwitchError extends Error{constructor(status,message){super(message);this.status=status;}}

export function createDbSwitch({neonDb,supabaseRestFetch,supabaseConfigured,forced,production,files=null,envKey=production?"production":"test",onChange=()=>{},now=Date.now}){
  const forcedBase=["neon","supabase"].includes(forced)?forced:null;
  let cache=null,cacheAt=0,ready=null,lastBase=null,running=null;

  const ensure=()=>ready||(ready=(async()=>{for(const s of STATE_SQL)await neonDb.raw(s);})().catch(e=>{ready=null;throw e;}));
  async function readState(){
    await ensure();
    const [row]=await neonDb.raw("SELECT * FROM gmao_bascule.etat WHERE id");
    return row;
  }
  function noteBase(base){if(lastBase&&lastBase!==base)onChange(base);lastBase=base;}

  // ---------- Repère dans Supabase (pour ne pas réveiller Neon à chaque requête) ----------
  // Neon reste l'état complet. Supabase garde un repère par environnement (production / test) :
  // base active + « confirmé jusqu'à ». Tant que le repère dit Supabase et que la confirmation
  // est valable, Neon n'est pas interrogé : il ne se réveille que pour la copie de nuit, une
  // bascule, ou quand le repère n'est plus confirmé (après 15 min sans activité, ou panne de Supabase).
  const pointerPath="engineering_bascule";
  async function readPointer(){
    const rows=await supabaseRestFetch(pointerPath,"GET",{query:"?select=base,statut,statut_depuis,change_le,confirme_jusqua&id=eq."+encodeURIComponent(envKey)+"&limit=1"});
    return rows?.[0]||null;
  }
  async function writePointer(fields){
    if(!supabaseConfigured)return false;
    try{
      await supabaseRestFetch(pointerPath,"POST",{query:"?on_conflict=id",prefer:"resolution=merge-duplicates,return=minimal",
        body:{id:envKey,...fields,confirme_jusqua:fields.base==="supabase"?new Date(now()+LEASE_MS).toISOString():null,maj_le:new Date().toISOString()}});
      return true;
    }catch{return false;}
  }
  function renewPointer(){
    supabaseRestFetch(pointerPath,"PATCH",{query:"?id=eq."+encodeURIComponent(envKey)+"&base=eq.supabase",prefer:"return=minimal",
      body:{confirme_jusqua:new Date(now()+LEASE_MS).toISOString()}}).catch(()=>{});
  }
  function fromRow(row){
    // Un transfert interrompu (instance arrêtée) ne bloque pas les écritures plus de 10 min.
    const stale=row.statut==="transfert"&&row.statut_depuis&&now()-new Date(row.statut_depuis).getTime()>600000;
    return {base:row.base==="neon"?"neon":"supabase",statut:stale?"normal":(row.statut||"normal")};
  }
  async function fromNeon(){
    const row=await readState();
    // Le repère Supabase suit l'état Neon dès que Supabase répond (ex. après une panne).
    if(supabaseConfigured)writePointer({base:row.base,statut:row.statut,statut_depuis:row.statut_depuis,change_le:row.change_le});
    return fromRow(row);
  }

  // Base à utiliser pour une requête.
  async function current(){
    if(forcedBase)return {base:forcedBase,statut:"normal",force:true};
    if(!neonDb)return {base:"supabase",statut:"normal"};
    if(cache&&now()-cacheAt<STATE_TTL_MS)return cache;
    const previous=cache;
    let next=null;
    if(supabaseConfigured){
      try{
        const p=await readPointer();
        const confirmed=p&&p.base==="supabase"&&p.confirme_jusqua&&new Date(p.confirme_jusqua).getTime()>now();
        // Cette instance travaillait sur Neon : on revérifie dans Neon avant de croire le repère.
        if(p&&(p.base==="neon"||(confirmed&&previous?.base!=="neon"))){
          next=fromRow(p);
          if(confirmed&&new Date(p.confirme_jusqua).getTime()-now()<LEASE_MS/2)renewPointer();
        }
      }catch{/* Supabase ne répond pas : Neon décide. */}
    }
    if(!next){
      try{next=await fromNeon();}
      catch{next=previous||{base:"supabase",statut:"normal"};cache=next;cacheAt=now()-STATE_TTL_MS+2000;noteBase(next.base);return next;}
    }
    cache=next;cacheAt=now();
    noteBase(cache.base);
    return cache;
  }
  function forget(){cache=null;cacheAt=0;}

  async function patchState(fields,entry){
    await ensure();
    const keys=Object.keys(fields);
    const sets=keys.map((k,i)=>`"${k}"=$${i+1}`);
    const values=keys.map(k=>fields[k]!==null&&typeof fields[k]==="object"&&!(fields[k] instanceof Date)?JSON.stringify(fields[k]):fields[k]);
    if(entry){sets.push(`journal=(SELECT coalesce(jsonb_agg(e ORDER BY o),'[]'::jsonb) FROM (SELECT e,o FROM jsonb_array_elements(jsonb_build_array($${values.length+1}::jsonb)||journal) WITH ORDINALITY x(e,o) ORDER BY o LIMIT 30) y)`);values.push(JSON.stringify({le:new Date().toISOString(),...entry}));}
    const [row]=await neonDb.raw(`UPDATE gmao_bascule.etat SET ${sets.join(", ")} WHERE id RETURNING base,statut,statut_depuis,change_le`,values);
    if(row&&("base" in fields||"statut" in fields))await writePointer({base:row.base,statut:row.statut,statut_depuis:row.statut_depuis,change_le:row.change_le});
    forget();
  }

  // ---------- Copie Supabase → Neon ----------
  async function supabaseRpc(name,body){return supabaseRestFetch("rpc/"+name,"POST",{body});}
  async function readSupabaseTable(table,pk,cols){
    const order=(pk?.length?pk:cols.slice(0,1)).map(c=>c+".asc").join(",");
    const rows=[];
    for(let offset=0;;offset+=1000){
      const page=await supabaseRestFetch(table,"GET",{query:`?select=*&order=${order}&limit=1000&offset=${offset}`});
      rows.push(...page);
      if(page.length<1000)return rows;
    }
  }
  async function readPrivateTable(table){
    const rows=[];
    for(let offset=0;;offset+=200){
      const page=await supabaseRpc("engineering_export_private_page",{p_table:table,p_offset:offset,p_limit:200});
      rows.push(...(page||[]));
      if(!page||page.length<200)return rows;
    }
  }
  async function runAll(statements){
    if(!statements.length)return [];
    await ensure();
    const [row]=await neonDb.raw("SELECT gmao_bascule.executer($1::text[]) r",[statements]);
    return row?.r||[];
  }
  async function neonColumns(){
    return neonDb.raw(`SELECT n.nspname s, c.relname t, a.attname c, format_type(a.atttypid,a.atttypmod) type, a.attgenerated<>'' gen
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname IN ('public','engineering_private') AND a.attnum>0 AND NOT a.attisdropped`);
  }
  async function supabaseTables(ddl){
    // Liste des tables et clés primaires lue dans la structure exportée.
    const tables=new Map();
    for(const col of ddl.cols||[]){const k=col.s+"."+col.t;if(!tables.has(k))tables.set(k,{s:col.s,t:col.t,cols:[],pk:[]});tables.get(k).cols.push(col.c);}
    for(const c of ddl.cons||[]){
      const m=/^ALTER TABLE ([\w"]+)\.([\w"]+) ADD CONSTRAINT \S+ PRIMARY KEY \(([^)]+)\)/.exec(c);
      if(m){const k=m[1].replace(/"/g,"")+"."+m[2].replace(/"/g,"");if(tables.has(k))tables.get(k).pk=m[3].split(",").map(x=>x.trim().replace(/"/g,""));}
    }
    return [...tables.values()];
  }

  async function copyToNeon(who,{force=false}={}){
    const st=await current();
    if(st.base==="neon")throw new SwitchError(409,"Neon est la base active : la copie depuis Supabase écraserait les saisies faites dans Neon. Revenez d'abord sur Supabase.");
    if(!supabaseConfigured)throw new SwitchError(503,"Supabase n'est pas configuré sur ce déploiement.");
    const started=now();
    // 1. Lecture complète de Supabase (structure + toutes les lignes). Rien n'est touché dans Neon avant.
    let ddl=null,structureSource="supabase";
    try{ddl=await supabaseRpc("engineering_export_ddl",{});}catch(e){
      if(!/PGRST202|engineering_export_ddl|404/.test(String(e?.message)))throw new SwitchError(502,"Supabase ne répond pas : la copie de secours Neon n'a pas été modifiée. ("+String(e?.message||e).slice(0,160)+")");
      structureSource="code";
    }
    const schema=ddl?buildNeonSchema(ddl):{before:NEON_SCHEMA_BEFORE,after:NEON_SCHEMA_AFTER};
    let tables;
    if(ddl)tables=await supabaseTables(ddl);
    else{
      // Ancienne structure intégrée au code : tables lues dans Neon après création.
      await runAll(schema.before);
      const cols=await neonColumns(),map=new Map();
      for(const c of cols){const k=c.s+"."+c.t;if(!map.has(k))map.set(k,{s:c.s,t:c.t,cols:[],pk:[]});map.get(k).cols.push(c.c);}
      tables=[...map.values()];
    }
    // Copie partielle : seules les tables modifiées dans Supabase depuis la dernière copie sont relues
    // (compteur de modifications par table). Copie complète si rien n'est connu, après un passage sur Neon,
    // à la demande (force) ou si la dernière copie complète a plus de 7 jours.
    const prev=await readState();
    let versions=null;
    try{versions=ddl?await supabaseRpc("engineering_table_versions",{}):null;}catch{versions=null;}
    const existingBefore=await neonColumns();
    const neonShape=new Map();
    for(const c of existingBefore){const k=c.s+"."+c.t;neonShape.set(k,(neonShape.get(k)||"")+c.c+":"+c.type+";");}
    const ddlShape=new Map();
    for(const c of ddl?.cols||[]){const k=c.s+"."+c.t;ddlShape.set(k,(ddlShape.get(k)||"")+c.c+":"+c.type+";");}
    const shapeOf=s=>s?s.split(";").filter(Boolean).sort().join(";"):"";
    const complete=force||!versions||!prev?.copie_versions||!prev?.copie_complete_le||now()-new Date(prev.copie_complete_le).getTime()>7*86400e3;
    const changed=t=>{
      const k=t.s+"."+t.t;
      if(complete||!neonShape.has(k))return true;
      if(ddl&&shapeOf(ddlShape.get(k))!==shapeOf(neonShape.get(k)))return true;
      return versions[k]===undefined||prev.copie_versions[k]!==versions[k];
    };
    const toCopy=tables.filter(changed);
    const data=new Map();
    try{
      for(const t of toCopy){
        data.set(t.s+"."+t.t,t.s==="engineering_private"?await readPrivateTable(t.t):await readSupabaseTable(t.t,t.pk,t.cols));
      }
    }catch(e){throw new SwitchError(502,"Lecture de Supabase interrompue : la copie de secours Neon n'a pas été modifiée. ("+String(e?.message||e).slice(0,160)+")");}

    // Garde-fou : une lecture anormalement vide ne remplace pas une copie de secours pleine.
    const totalSupabase=[...data.values()].reduce((a,r)=>a+r.length,0);
    if(!force&&data.size){
      const names=[...data.keys()];
      const [{n:totalNeon}]=await neonDb.raw(`SELECT coalesce(sum((xpath('/row/n/text()',query_to_xml(format('SELECT count(*) n FROM %I.%I',n.nspname,c.relname),false,true,'')))[1]::text::bigint),0)::bigint n
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND n.nspname IN ('public','engineering_private') AND n.nspname||'.'||c.relname = ANY($1::text[])`,[names]);
      if(Number(totalNeon)>500&&totalSupabase<Number(totalNeon)*0.5)
        throw new SwitchError(409,`Supabase renvoie ${totalSupabase} lignes contre environ ${totalNeon} dans la copie de secours : copie arrêtée par sécurité, Neon n'a pas été modifié.`);
    }
    // 2. Structure : nouvelles tables, index, fonctions, vues.
    const erreursStructure=ddl?await runAll(schema.before):[];
    // 3. Liens et déclencheurs retirés, tables vidées, nouvelles colonnes ajoutées (tables vides).
    const drops=await neonDb.raw(`SELECT format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I',conrelid::regclass,conname) x FROM pg_constraint
      WHERE contype='f' AND connamespace IN ('public'::regnamespace,'engineering_private'::regnamespace)
      UNION ALL SELECT format('DROP TRIGGER IF EXISTS %I ON %s',tgname,tgrelid::regclass) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      WHERE NOT t.tgisinternal AND c.relnamespace IN ('public'::regnamespace,'engineering_private'::regnamespace)`);
    await runAll(drops.map(d=>d.x));
    const existing=await neonColumns();
    const present=new Set(existing.map(c=>c.s+"."+c.t));
    const tableNames=[...data.keys()].filter(k=>present.has(k)).map(k=>{const [s,t]=k.split(".");return `"${s}"."${t}"`;});
    if(tableNames.length)await neonDb.raw("TRUNCATE "+tableNames.join(", ")+" RESTART IDENTITY");
    if(ddl){
      const have=new Map(existing.map(c=>[c.s+"."+c.t+"."+c.c,c]));
      for(const col of ddl.cols||[]){
        const cur=have.get(col.s+"."+col.t+"."+col.c),name=`"${col.s}"."${col.t}"`;
        try{
          if(!cur)await neonDb.raw(`ALTER TABLE ${name} ADD COLUMN IF NOT EXISTS ${col.spec}`);
          else if(cur.type!==col.type&&!cur.gen)await neonDb.raw(`ALTER TABLE ${name} ALTER COLUMN "${col.c}" TYPE ${col.type} USING "${col.c}"::text::${col.type}`);
        }catch(e){erreursStructure.push({sql:`colonne ${col.s}.${col.t}.${col.c}`,erreur:String(e?.message||e).slice(0,200)});}
      }
    }
    // 4. Données.
    const cols=await neonColumns(),insertable=new Map();
    for(const c of cols)if(!c.gen){const k=c.s+"."+c.t;if(!insertable.has(k))insertable.set(k,[]);insertable.get(k).push(c.c);}
    const tablesRapport=[];
    for(const [key,rows] of data){
      const [s,t]=key.split("."),list=insertable.get(key);
      if(!list){tablesRapport.push({table:key,erreur:"table absente dans Neon"});continue;}
      try{
        const name=`"${s}"."${t}"`,collist=list.map(c=>`"${c}"`).join(", ");
        for(let i=0;i<rows.length;i+=BATCH)
          await neonDb.raw(`INSERT INTO ${name} (${collist}) OVERRIDING SYSTEM VALUE SELECT ${collist} FROM json_populate_recordset(NULL::${name}, $1::json)`,[JSON.stringify(rows.slice(i,i+BATCH))]);
        const [{n}]=await neonDb.raw(`SELECT count(*)::int n FROM ${name}`);
        tablesRapport.push({table:key,supabase:rows.length,neon:n});
      }catch(e){tablesRapport.push({table:key,supabase:rows.length,erreur:String(e?.message||e).slice(0,200)});}
    }
    // 5. Liens, déclencheurs, compteurs d'identifiants.
    const erreursFin=await runAll(schema.after);
    await neonDb.raw(`DO $d$ DECLARE r record; BEGIN
      FOR r IN SELECT format('%I.%I',n.nspname,c.relname) tbl, a.attname col, pg_get_serial_sequence(format('%I.%I',n.nspname,c.relname),a.attname) seq
        FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname IN ('public','engineering_private') AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped
          AND pg_get_serial_sequence(format('%I.%I',n.nspname,c.relname),a.attname) IS NOT NULL LOOP
        EXECUTE format('SELECT setval(%L, coalesce((SELECT max(%I) FROM %s),0)+1, false)', r.seq, r.col, r.tbl);
      END LOOP; END $d$`);
    neonDb.resetMeta?.();
    // Fichiers joints : seulement les nouveaux ou modifiés. Un échec n'annule pas la copie des données.
    let fichiers=null;
    if(files){try{fichiers=await files.syncFromSupabase();}catch(e){fichiers={erreur:String(e?.message||e).slice(0,200)};}}
    const ecarts=tablesRapport.filter(r=>r.erreur||r.supabase!==r.neon);
    // Versions retenues : celles des tables bien copiées ; une table en erreur sera relue la prochaine fois.
    let nextVersions=null;
    if(versions){
      nextVersions={...(complete?{}:prev?.copie_versions||{})};
      const failed=new Set(ecarts.map(r=>r.table));
      for(const t of tables){const k=t.s+"."+t.t;if(data.has(k)){if(failed.has(k))delete nextVersions[k];else if(versions[k]!==undefined)nextVersions[k]=versions[k];}}
    }
    const rapport={tables:tables.length,copiees:tablesRapport.length,complete,lignes:tablesRapport.reduce((a,r)=>a+(r.supabase||0),0),ecarts,
      erreurs:[...erreursStructure,...erreursFin].slice(0,30),fichiers,structure:structureSource,duree_s:Math.round((now()-started)/1000)};
    const ok=!ecarts.length&&!rapport.erreurs.length&&!fichiers?.erreur;
    await patchState({derniere_copie:new Date(),copie_ok:ok,copie_par:who,copie_rapport:rapport,copie_versions:nextVersions,
      ...(complete&&ok?{copie_complete_le:new Date()}:{})},{action:"copie",par:who,ok,lignes:rapport.lignes,tables:rapport.copiees});
    return {ok,...rapport};
  }

  // ---------- Retour Neon → Supabase ----------
  async function copyToSupabase(simulate){
    const tables=await neonDb.raw(`SELECT n.nspname s, c.relname t FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname IN ('public','engineering_private') AND c.relname<>'engineering_bascule' ORDER BY 1,2`);
    const report=[];
    for(const {s,t} of tables){
      const name=`"${s}"."${t}"`;
      try{
        const rows=(await neonDb.raw(`SELECT row_to_json(x) r FROM ${name} x`)).map(r=>r.r);
        let written=0;
        if(!simulate)for(let i=0;i<rows.length;i+=IMPORT_BATCH)
          written+=Number(await supabaseRpc("engineering_import_rows",{p_schema:s,p_table:t,p_rows:rows.slice(i,i+IMPORT_BATCH)}))||0;
        report.push({table:s+"."+t,neon:rows.length,ecrites:simulate?null:written});
      }catch(e){report.push({table:s+"."+t,erreur:String(e?.message||e).slice(0,200)});}
    }
    let compteurs=null;
    if(!simulate)compteurs=await supabaseRpc("engineering_resync_sequences",{});
    const fichiers=files?await files.pushToSupabase(simulate):null;
    const erreurs=[...report.filter(r=>r.erreur),...(fichiers?.erreurs||[]).map(e=>({table:"fichier "+e.fichier,erreur:e.erreur}))];
    return {simulation:simulate,tables:report.length,lignes:report.reduce((a,r)=>a+(r.neon||0),0),erreurs,compteurs,fichiers};
  }

  // ---------- Bascule ----------
  async function exclusive(fn){
    if(running)throw new SwitchError(409,"Une copie ou une bascule est déjà en cours.");
    running=fn().finally(()=>{running=null;});
    return running;
  }
  async function setTransfer(on){await patchState({statut:on?"transfert":"normal",statut_depuis:on?new Date():null});}

  async function switchTo(target,who,{sansCopie=false}={}){
    if(forcedBase)throw new SwitchError(409,"La base est imposée par le réglage ENGINEERING_DB_PROVIDER de ce déploiement.");
    if(!["neon","supabase"].includes(target))throw new SwitchError(400,"Base inconnue.");
    return exclusive(async()=>{
      const st=await readState();
      if(st.base===target)throw new SwitchError(409,target==="neon"?"Neon est déjà la base active.":"Supabase est déjà la base active.");
      if(target==="neon"){
        let copie=null,avertissement=null;
        if(!sansCopie){
          await setTransfer(true);
          try{copie=await copyToNeon(who);}
          catch(e){await setTransfer(false);throw new SwitchError(502,(e.message||String(e))+" Vous pouvez basculer sans dernière copie : Neon gardera la copie du "+(st.derniere_copie?new Date(st.derniere_copie).toLocaleString("fr-FR",{timeZone:"Africa/Algiers"}):"(aucune)")+".");}
        }else avertissement="Bascule sans dernière copie : Neon contient les données de la dernière copie.";
        await patchState({base:"neon",statut:"normal",statut_depuis:null,change_le:new Date(),change_par:who,copie_versions:null},{action:"bascule",vers:"neon",par:who,sansCopie});
        return {base:"neon",copie,avertissement};
      }
      // Retour sur Supabase : saisies de Neon recopiées (en test : simulation, Supabase est partagé avec la production).
      if(!supabaseConfigured)throw new SwitchError(503,"Supabase n'est pas configuré sur ce déploiement.");
      const simulate=!production;
      await setTransfer(true);
      let retour;
      try{retour=await copyToSupabase(simulate);}
      catch(e){await setTransfer(false);throw new SwitchError(502,"Supabase ne répond pas : la production reste sur Neon. ("+String(e?.message||e).slice(0,160)+")");}
      if(retour.erreurs.length&&!simulate){await setTransfer(false);await patchState({retour_rapport:retour},{action:"retour",par:who,ok:false});
        throw new SwitchError(502,"Recopie vers Supabase incomplète ("+retour.erreurs.length+" table(s)) : la production reste sur Neon.");}
      await patchState({base:"supabase",statut:"normal",statut_depuis:null,change_le:new Date(),change_par:who,dernier_retour:new Date(),retour_rapport:retour},
        {action:"bascule",vers:"supabase",par:who,simulation:simulate,lignes:retour.lignes});
      return {base:"supabase",retour};
    });
  }

  async function copyNow(who,options={}){return exclusive(async()=>{
    try{return await copyToNeon(who,options);}
    catch(e){if(e instanceof SwitchError&&e.status===409)throw e;await patchState({copie_ok:false,copie_rapport:{erreur:String(e?.message||e).slice(0,300)}},{action:"copie",par:who,ok:false}).catch(()=>{});throw e;}
  });}

  async function status(){
    if(!neonDb)return {neonConfiguree:false,base:forcedBase||"supabase",force:Boolean(forcedBase)};
    const t0=now();
    const row=await readState();
    const latence_ms=now()-t0;
    let neon={latence_ms};
    try{
      const [m]=await neonDb.raw(`SELECT pg_database_size(current_database())::bigint taille, current_setting('server_version') version,
        (SELECT count(*) FROM pg_stat_activity WHERE datname=current_database())::int connexions,
        (SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('public','engineering_private'))::int tables,
        coalesce((SELECT count(*) FROM gmao_bascule.fichiers),0)::int fichiers,
        coalesce((SELECT sum(taille) FROM gmao_bascule.fichiers),0)::bigint fichiers_taille,
        coalesce((SELECT count(*) FROM gmao_bascule.fichiers WHERE a_renvoyer),0)::int fichiers_a_renvoyer`);
      neon={...neon,...m,taille:Number(m.taille),fichiers_taille:Number(m.fichiers_taille),quota:512*1024*1024};
    }catch(e){
      // gmao_bascule.fichiers n'existe pas encore (aucune copie de fichiers) : mesure sans les fichiers.
      try{const [m]=await neonDb.raw("SELECT pg_database_size(current_database())::bigint taille, current_setting('server_version') version");
        neon={...neon,taille:Number(m.taille),version:m.version,fichiers:0,fichiers_taille:0,quota:512*1024*1024};}catch{}
    }
    return {neon,neonConfiguree:true,supabaseConfiguree:supabaseConfigured,production,force:Boolean(forcedBase),
      base:forcedBase||row.base,statut:row.statut,change_le:row.change_le,change_par:row.change_par,
      derniere_copie:row.derniere_copie,copie_ok:row.copie_ok,copie_par:row.copie_par,copie_rapport:row.copie_rapport,
      dernier_retour:row.dernier_retour,retour_rapport:row.retour_rapport,journal:(row.journal||[]).slice(0,10),enCours:Boolean(running)};
  }

  // Copie de nuit : au plus une fois toutes les 20 h, jamais quand Neon est la base active.
  async function nightly(){
    const row=await readState();
    if(forcedBase==="neon"||row.base==="neon")return {ignoree:"Neon est la base active."};
    if(row.derniere_copie&&now()-new Date(row.derniere_copie).getTime()<20*3600e3)return {ignoree:"Copie déjà faite il y a moins de 20 h."};
    return copyNow("copie automatique");
  }

  return {current,forget,status,copyNow,switchTo,nightly,forced:forcedBase};
}
