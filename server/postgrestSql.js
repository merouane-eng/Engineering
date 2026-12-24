// Traduction des requêtes de style PostgREST (celles que l'app envoie à Supabase) en SQL
// paramétré pour une base Postgres directe (Neon). Seule la syntaxe utilisée par le serveur
// est prise en charge : select (avec relations « parent(colonnes) »), filtres eq/neq/gt/gte/
// lt/lte/like/ilike/is/in/cs, not., or=(...) et and(...), order, limit, offset, on_conflict,
// Prefer resolution=merge-duplicates|ignore-duplicates et return=representation.
// Le résultat est construit en JSON par Postgres (json_agg), comme le fait PostgREST : les dates,
// nombres et booléens arrivent dans le même format qu'avant.

const IDENT=/^[A-Za-z_][A-Za-z0-9_]*$/;
const OPS={eq:"=",neq:"<>",gt:">",gte:">=",lt:"<",lte:"<="};
const RESERVED=new Set(["select","order","limit","offset","on_conflict","columns","or","and"]);

export class QueryError extends Error{
  constructor(message,code="PGRST100"){super(JSON.stringify({code,message}));this.code=code;}
}

export const q=name=>{
  if(!IDENT.test(String(name)))throw new QueryError("Nom invalide : "+name);
  return `"${name}"`;
};

// Découpe « a,b(c,d),"e,f" » au premier niveau.
export function splitTop(text,sep=","){
  const out=[];let depth=0,quoted=false,cur="";
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'&&text[i-1]!=="\\"){quoted=!quoted;cur+=ch;continue;}
    if(!quoted){
      if(ch==="(")depth++;
      else if(ch===")")depth--;
      else if(ch===sep&&depth===0){out.push(cur);cur="";continue;}
    }
    cur+=ch;
  }
  if(cur!=="")out.push(cur);
  return out;
}

const unquote=v=>{
  const s=String(v);
  return s.length>=2&&s.startsWith('"')&&s.endsWith('"')?s.slice(1,-1).replace(/\\"/g,'"'):s;
};

class Params{
  constructor(){this.values=[];}
  add(v){this.values.push(v);return "$"+this.values.length;}
}

// Une condition « op.valeur » (déjà séparée de la colonne).
function condition(colSql,expr,params){
  let negate=false;
  if(expr.startsWith("not.")){negate=true;expr=expr.slice(4);}
  const dot=expr.indexOf(".");
  if(dot<0)throw new QueryError("Filtre invalide : "+expr);
  const op=expr.slice(0,dot),raw=expr.slice(dot+1);
  let sql;
  if(OPS[op])sql=`${colSql} ${OPS[op]} ${params.add(unquote(raw))}`;
  else if(op==="like"||op==="ilike")sql=`${colSql}::text ${op==="like"?"LIKE":"ILIKE"} ${params.add(unquote(raw).replace(/\*/g,"%"))}`;
  else if(op==="is"){
    const v=raw.toLowerCase();
    if(!["null","true","false","unknown"].includes(v))throw new QueryError("Filtre is invalide : "+raw);
    sql=`${colSql} IS ${v.toUpperCase()}`;
  }else if(op==="in"){
    if(!raw.startsWith("(")||!raw.endsWith(")"))throw new QueryError("Filtre in invalide : "+raw);
    const items=splitTop(raw.slice(1,-1)).map(unquote);
    sql=items.length?`${colSql} = ANY(${params.add(items)})`:"FALSE";
  }else if(op==="cs"&&raw.trim().startsWith("[")){
    sql=`${colSql} @> ${params.add(raw)}::jsonb`;
  }else if(op==="cs"){
    const inner=raw.startsWith("{")&&raw.endsWith("}")?raw.slice(1,-1):raw;
    sql=`${colSql} @> ${params.add(splitTop(inner).map(unquote))}`;
  }else throw new QueryError("Opérateur non pris en charge : "+op);
  return negate?`NOT (${sql})`:sql;
}

// Arbre logique de or=(...) / and=(...).
function logic(kind,inner,alias,params){
  const parts=splitTop(inner).map(item=>{
    let neg=false,it=item.trim();
    if(it.startsWith("not.")&&/^not\.(and|or)\(/.test(it)){neg=true;it=it.slice(4);}
    const m=/^(and|or)\((.*)\)$/s.exec(it);
    if(m){const s=logic(m[1],m[2],alias,params);return neg?`NOT ${s}`:s;}
    const dot=it.indexOf(".");
    if(dot<0)throw new QueryError("Condition invalide : "+it);
    return condition(`${alias}.${q(it.slice(0,dot))}`,it.slice(dot+1),params);
  });
  return "("+parts.join(kind==="or"?" OR ":" AND ")+")";
}

function whereClause(search,alias,params){
  const parts=[];
  for(const [key,value] of search){
    if(key==="or"||key==="and"){
      if(!value.startsWith("(")||!value.endsWith(")"))throw new QueryError("Expression "+key+" invalide");
      parts.push(logic(key,value.slice(1,-1),alias,params));
    }else if(key==="not.or"||key==="not.and"){
      parts.push("NOT "+logic(key.slice(4),value.slice(1,-1),alias,params));
    }else if(!RESERVED.has(key)){
      parts.push(condition(`${alias}.${q(key)}`,value,params));
    }
  }
  return parts.length?" WHERE "+parts.join(" AND "):"";
}

function orderClause(order,alias){
  if(!order)return "";
  const items=order.split(",").filter(Boolean).map(item=>{
    const [col,...mods]=item.split(".");
    let s=`${alias}.${q(col)}`;
    for(const m of mods){
      if(m==="asc")s+=" ASC";else if(m==="desc")s+=" DESC";
      else if(m==="nullsfirst")s+=" NULLS FIRST";else if(m==="nullslast")s+=" NULLS LAST";
      else throw new QueryError("Tri invalide : "+item);
    }
    return s;
  });
  return " ORDER BY "+items.join(", ");
}

const intParam=(v,name)=>{
  if(v==null||v==="")return null;
  const n=Number(v);
  if(!Number.isInteger(n)||n<0)throw new QueryError(name+" invalide");
  return n;
};

// Colonnes du select (alias:col, col::type, relation(colonnes)).
function selectList(select,table,alias,meta,depth=0){
  const items=splitTop(select||"*").map(s=>s.trim()).filter(Boolean);
  return items.map(item=>{
    if(item==="*")return `${alias}.*`;
    let label=null,body=item;
    const colon=/^([A-Za-z_][A-Za-z0-9_]*):(?!:)(.*)$/s.exec(item);
    if(colon){label=colon[1];body=colon[2];}
    const rel=/^([A-Za-z_][A-Za-z0-9_]*)(?:!inner)?\((.*)\)$/s.exec(body);
    if(rel){
      if(depth>1)throw new QueryError("Relations trop imbriquées");
      const parent=rel[1];
      const fk=meta?.foreignKey?.(table,parent);
      if(!fk)throw new QueryError(`Relation inconnue entre ${table} et ${parent}`,"PGRST200");
      const a=`r${depth}_${parent}`;
      const cols=selectList(rel[2],parent,a,meta,depth+1);
      const join=fk.from.map((c,i)=>`${a}.${q(fk.to[i])} = ${alias}.${q(c)}`).join(" AND ");
      return `(SELECT row_to_json(x) FROM (SELECT ${cols.join(", ")} FROM ${q(parent)} ${a} WHERE ${join} LIMIT 1) x) AS ${q(label||parent)}`;
    }
    const cast=/^([A-Za-z_][A-Za-z0-9_]*)::([A-Za-z_][A-Za-z0-9_ ]*)$/.exec(body);
    if(cast)return `${alias}.${q(cast[1])}::${cast[2].trim()} AS ${q(label||cast[1])}`;
    return label?`${alias}.${q(body)} AS ${q(label)}`:`${alias}.${q(body)}`;
  });
}

const preferHas=(prefer,token)=>String(prefer||"").split(",").map(s=>s.trim()).includes(token);

/**
 * Construit { text, values, mode } pour une requête de type PostgREST.
 * mode = "rows" (JSON tableau), "none" (rien à renvoyer), ou "rpc".
 * meta : { primaryKey(table) → [cols], foreignKey(child,parent) → {from,to}, func(name) → {...} }
 */
export function buildQuery(table,method,query="",body,prefer,meta){
  const params=new Params();
  const search=new URLSearchParams(String(query||"").replace(/^[?]/,""));
  const alias="t0";
  const wantRows=preferHas(prefer,"return=representation");

  if(table.startsWith("rpc/")){
    const name=table.slice(4);
    const fn=meta?.func?.(name);
    if(!fn)throw new QueryError("Fonction introuvable : "+name,"PGRST202");
    const args=Object.entries(body||{}).map(([k,v])=>{
      const type=fn.args?.[k];
      if(!type)throw new QueryError(`Paramètre ${k} inconnu pour ${name}`,"PGRST202");
      const val=v!==null&&typeof v==="object"&&/json/.test(type)?JSON.stringify(v):v;
      return `${q(k)} => ${params.add(val)}::${type}`;
    });
    const call=`${q(name)}(${args.join(", ")})`;
    const text=fn.returnsSet
      ?`SELECT coalesce(json_agg(x), '[]'::json) AS r FROM ${call} x`
      :fn.composite?`SELECT row_to_json(x) AS r FROM ${call} x`:`SELECT to_json(${call}) AS r`;
    return {text,values:params.values,mode:"rows"};
  }

  q(table);
  if(method==="GET"){
    const cols=selectList(search.get("select"),table,alias,meta);
    const limit=intParam(search.get("limit"),"limit"),offset=intParam(search.get("offset"),"offset");
    const text=`SELECT coalesce(json_agg(x), '[]'::json) AS r FROM (SELECT ${cols.join(", ")} FROM ${q(table)} ${alias}`
      +whereClause(search,alias,params)+orderClause(search.get("order"),alias)
      +(limit!=null?` LIMIT ${limit}`:"")+(offset!=null?` OFFSET ${offset}`:"")+") x";
    return {text,values:params.values,mode:"rows"};
  }

  const returning=wantRows?` RETURNING ${alias}.*`:"";
  const wrap=inner=>wantRows
    ?{text:`WITH w AS (${inner}) SELECT coalesce(json_agg(w), '[]'::json) AS r FROM w`,values:params.values,mode:"rows"}
    :{text:inner,values:params.values,mode:"none"};

  if(method==="POST"){
    const rows=Array.isArray(body)?body:[body||{}];
    if(!rows.length)return {text:null,values:[],mode:wantRows?"empty":"none"};
    const keys=[...new Set(rows.flatMap(r=>Object.keys(r||{})))];
    keys.forEach(q);
    const colList=keys.map(q).join(", ");
    const source=`SELECT ${colList} FROM json_populate_recordset(NULL::${q(table)}, ${params.add(JSON.stringify(rows))}::json)`;
    let conflict="";
    const merge=preferHas(prefer,"resolution=merge-duplicates"),ignore=preferHas(prefer,"resolution=ignore-duplicates");
    if(merge||ignore){
      const target=(search.get("on_conflict")?search.get("on_conflict").split(","):meta?.primaryKey?.(table))||[];
      if(!target.length)throw new QueryError("Clé de conflit inconnue pour "+table);
      const updates=keys.filter(k=>!target.includes(k));
      conflict=` ON CONFLICT (${target.map(q).join(", ")}) `+(ignore||!updates.length?"DO NOTHING"
        :"DO UPDATE SET "+updates.map(k=>`${q(k)} = EXCLUDED.${q(k)}`).join(", "));
    }
    return wrap(`INSERT INTO ${q(table)} AS ${alias} (${colList}) ${source}${conflict}${returning}`);
  }

  if(method==="PATCH"){
    const keys=Object.keys(body||{});
    if(!keys.length)throw new QueryError("Aucune colonne à modifier");
    keys.forEach(q);
    const src=params.add(JSON.stringify(body));
    const where=whereClause(search,alias,params);
    const sets=keys.map(k=>`${q(k)} = s.${q(k)}`).join(", ");
    const text=`UPDATE ${q(table)} ${alias} SET ${sets} FROM json_populate_record(NULL::${q(table)}, ${src}::json) s`
      +(where?where:"")+returning;
    return wrap(text);
  }

  if(method==="DELETE"){
    const where=whereClause(search,alias,params);
    if(!where)throw new QueryError("Suppression sans filtre refusée","21000");
    return wrap(`DELETE FROM ${q(table)} ${alias}${where}${returning}`);
  }
  throw new QueryError("Méthode non prise en charge : "+method);
}
