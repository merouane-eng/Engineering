/**
 * Load all PostgREST rows in pages, respecting the usual 1000-row response cap.
 * Every request uses 500 rows, ordered by an immutable id tie-breaker.
 * Pages are fetched in parallel batches; rows keep the page order.
 */
export async function readAllSupabase(supabaseRequest,table,query="?select=*&order=id.desc",options={}){
  const pageSize=500;
  const maxRows=50000;
  const params=new URLSearchParams(String(query).replace(/^[?]/,""));
  params.delete("limit");
  params.delete("offset");
  const order=params.get("order");
  if(!order)params.set("order","id.desc");
  else if(!/(^|,)id[.](asc|desc)(,|$)/.test(order))
    params.set("order",order+",id.desc");
  const rows=[];
  // Les pages sont demandées par lots parallèles (au lieu d'une par une) : une table de
  // 1 500 lignes se charge en un seul aller-retour réseau au lieu de quatre.
  const parallel=Math.max(1,Number(options.parallel)||4);
  for(let start=0;start<maxRows;start+=pageSize*parallel){
    const offsets=[];
    for(let k=0;k<parallel&&start+k*pageSize<maxRows;k++)offsets.push(start+k*pageSize);
    const batches=await Promise.all(offsets.map(offset=>{
      const page=new URLSearchParams(params);
      page.set("limit",String(pageSize));
      page.set("offset",String(offset));
      return supabaseRequest(table,{query:"?"+page.toString()});
    }));
    for(const batch of batches){
      if(!Array.isArray(batch))throw new Error("Réponse Supabase inattendue pour "+table);
      rows.push(...batch);
      if(batch.length<pageSize)return rows;
    }
  }
  throw new Error("Historique de "+table+" supérieur à "+maxRows+" lignes : pagination côté écran nécessaire.");
}
