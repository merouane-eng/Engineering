/* Réutilisation des calculs (quota CPU Vercel).
   Un calcul n'est refait que si une des tables lues a changé :
   - écriture faite par ce serveur : connue tout de suite (bump) ;
   - écriture faite ailleurs (autre instance, production / test) : vue par la version des tables
     (fonction engineering_db_versions), vérifiée au plus une fois par recheckMs.
   Sans cette fonction, le résultat est simplement gardé recheckMs. */
export function createCalcCache({readVersions,recheckMs=60000,maxAgeMs=6*3600e3,maxEntries=80,batchMs=5000,now=Date.now}){
  const entries=new Map(),epochs=new Map();
  let global=0;
  const epochOf=tables=>global+"|"+tables.map(t=>epochs.get(t)||0).join(",");
  // Les versions sont lues pour toutes les tables suivies à la fois, et partagées pendant batchMs.
  const watched=new Set();
  let batch=null;
  async function versionsOf(tables){
    const missing=tables.filter(t=>!watched.has(t));
    missing.forEach(t=>watched.add(t));
    if(missing.length||!batch||now()-batch.at>=batchMs){
      const b={at:now(),promise:Promise.resolve().then(()=>readVersions([...watched]))};
      b.promise.catch(()=>{if(batch===b)batch=null;});
      batch=b;
    }
    try{
      const v=await batch.promise;
      return v&&typeof v==="object"?tables.map(t=>t+":"+(v[t]??"-")).join(","):null;
    }catch{return null;}
  }
  /** Résultat de compute() pour cette clé. Le résultat est partagé : ne jamais le modifier. */
  async function get(key,tables,compute,{recheck=recheckMs}={}){
    const epoch=epochOf(tables),hit=entries.get(key);
    if(hit&&hit.epoch===epoch&&now()-hit.at<maxAgeMs){
      if(now()-hit.checked<recheck)return hit.promise;
      // Une seule vérification à la fois, même avec plusieurs demandes simultanées.
      hit.checking??=versionsOf(tables).finally(()=>{hit.checking=null;});
      const v=await hit.checking;
      if(v!==null&&v===await hit.versions&&entries.get(key)===hit){hit.checked=now();return hit.promise;}
      if(entries.get(key)!==hit)return get(key,tables,compute,{recheck});
    }
    // Version lue AVANT les données : une écriture pendant le calcul provoque un nouveau calcul.
    const versions=versionsOf(tables);
    const entry={epoch,versions,at:now(),checked:now(),checking:null,promise:versions.then(()=>compute())};
    entries.delete(key);entries.set(key,entry);
    if(entries.size>maxEntries)entries.delete(entries.keys().next().value);
    entry.promise.catch(()=>{if(entries.get(key)===entry)entries.delete(key);});
    return entry.promise;
  }
  /** À appeler à chaque écriture : table précise, ou toutes si table est vide. */
  function bump(table){if(table)epochs.set(table,(epochs.get(table)||0)+1);else global++;}
  return {get,bump,clear:()=>entries.clear(),size:()=>entries.size};
}
