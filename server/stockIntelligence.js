// Analyse intelligente du stock : couverture, date de rupture estimée, besoins PM à venir, classes ABC,
// pièces dormantes, suggestions de seuils et de réapprovisionnement. Fonctions pures (testées sans base).
// Tout est calculé sur les données réelles : mouvements de consommation (WO, PM, sorties) et PM planifiées.

export const DEFAULT_SETTINGS={horizon_pm_jours:30,reservation_pm_jours:7,couverture_cible_jours:60,jours_dormant:180};
const CONSUMPTION=new Set(["CONSO_WO","CONSO_PM","SORTIE"]);
const OUTGOING=new Set(["CONSO_WO","CONSO_PM","SORTIE","TRANSFERT_SORTIE"]);
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const DAY=864e5;
const dayStr=d=>new Date(d).toISOString().slice(0,10);
const round1=v=>Math.round(v*10)/10;

export function settingsFrom(row){
  const v=row&&typeof row==="object"?row:{};
  const pick=(k,min,max)=>{if(v[k]==null||v[k]==="")return DEFAULT_SETTINGS[k];const n=Math.round(num(v[k]));return n>=min&&n<=max?n:DEFAULT_SETTINGS[k];};
  return {horizon_pm_jours:pick("horizon_pm_jours",1,365),reservation_pm_jours:pick("reservation_pm_jours",0,90),
    couverture_cible_jours:pick("couverture_cible_jours",7,365),jours_dormant:pick("jours_dormant",30,730)};
}

// Kit applicable à une PM : lignes propres à la fréquence prioritaires sur les lignes « toutes fréquences ».
export function kitFor(kits,machine,frequence){
  const own=kits.filter(k=>k.machine_tag===machine);
  const byPiece=new Map();
  for(const k of own.filter(k=>!k.frequence))byPiece.set(k.piece_id,k);
  for(const k of own.filter(k=>k.frequence&&k.frequence===frequence))byPiece.set(k.piece_id,k);
  return [...byPiece.values()];
}

// Besoins des PM planifiées dans l'horizon (PM en retard comprises). La disponibilité est allouée
// dans l'ordre des dates : deux PM qui ont besoin de la même pièce ne comptent pas deux fois le même stock.
export function pmNeeds({pms,kits,totals,reservations=new Map(),pieces=new Map(),horizon=30,today=new Date()}){
  const limit=dayStr(today.getTime()+horizon*DAY),todayStr=dayStr(today);
  const left=new Map([...totals].map(([id,t])=>[id,num(t.disponible)]));
  const out=[];
  const list=pms.filter(p=>p.statut==="Planifiée"&&String(p.date_prevue||"").slice(0,10)<=limit)
    .sort((a,b)=>String(a.date_prevue).localeCompare(String(b.date_prevue))||a.id-b.id);
  for(const pm of list){
    const kit=kitFor(kits,pm.machine_tag,pm.frequence);
    if(!kit.length)continue;
    const res=reservations.get(pm.id)||null;
    const lignes=kit.map(k=>{
      const p=pieces.get(k.piece_id)||{};
      const reservedLine=res?.lignes?.find(l=>l.piece_id===k.piece_id);
      const reserved=num(reservedLine?.qte_reservee);
      const need=Math.max(0,num(k.quantite)-reserved);
      const avail=left.get(k.piece_id)||0;
      const covered=Math.min(need,Math.max(avail,0));
      left.set(k.piece_id,avail-covered);
      return {piece_id:k.piece_id,reference:p.reference||"",designation:p.designation||"",unite:p.unite||"",quantite:num(k.quantite),
        reservee:reserved,a_couvrir:need,couverte:covered,manque:need-covered};
    });
    const manque=lignes.reduce((a,l)=>a+l.manque,0),reste=lignes.reduce((a,l)=>a+l.a_couvrir,0);
    const date=String(pm.date_prevue).slice(0,10);
    const statut=res&&reste===0?"Réservée":manque===0?(res?"Réservée partiellement":"Couverte"):lignes.some(l=>l.couverte+l.reservee>0)?"Partielle":"Non couverte";
    out.push({pm_id:pm.id,machine_tag:pm.machine_tag,machine_designation:pm.machine_designation||"",unite:pm.unite,frequence:pm.frequence,
      date_prevue:date,jours:Math.round((new Date(date+"T00:00:00").getTime()-new Date(todayStr+"T00:00:00").getTime())/DAY),
      en_retard:date<todayStr,statut,demande_id:res?.id||null,demande_numero:res?.numero||null,lignes,manque});
  }
  return out;
}

// Analyse par pièce.
export function analyzePieces({pieces,totals,moves,needsByPiece=new Map(),settings=DEFAULT_SETTINGS,today=new Date()}){
  const now=today.getTime(),d90=now-90*DAY,d365=now-365*DAY,dDormant=now-settings.jours_dormant*DAY;
  const stats=new Map();
  for(const m of moves){
    const t=new Date(m.cree_le).getTime();if(!Number.isFinite(t))continue;
    const s=stats.get(m.piece_id)||{c90:0,c365:0,n:0,lastOut:0,lastMove:0};
    const q=Math.abs(num(m.quantite));
    if(CONSUMPTION.has(m.type)){if(t>=d90)s.c90+=q;if(t>=d365){s.c365+=q;s.n++;}}
    // Retour sur un bon de sortie : la pièce n'a pas été consommée.
    else if(m.type==="RETOUR"){if(t>=d90)s.c90-=q;if(t>=d365)s.c365-=q;}
    if(OUTGOING.has(m.type))s.lastOut=Math.max(s.lastOut,t);
    if(num(m.quantite))s.lastMove=Math.max(s.lastMove,t);
    stats.set(m.piece_id,s);
  }
  for(const s of stats.values()){s.c90=Math.max(0,s.c90);s.c365=Math.max(0,s.c365);}
  const active=pieces.filter(p=>p.actif!==false);
  // Classes ABC sur la consommation des 12 derniers mois (80 % / 15 % / 5 %).
  const ranked=active.map(p=>[p.id,stats.get(p.id)?.c365||0]).filter(([,c])=>c>0).sort((a,b)=>b[1]-a[1]);
  const total=ranked.reduce((a,[,c])=>a+c,0),abc=new Map();let cum=0;
  for(const [id,c] of ranked){const before=cum;cum+=c;abc.set(id,before/total<0.8?"A":before/total<0.95?"B":"C");}
  return active.map(p=>{
    const t=totals.get(p.id)||{physique:0,reservee:0,disponible:0},s=stats.get(p.id)||{c90:0,c365:0,n:0,lastOut:0,lastMove:0};
    const dispo=num(t.disponible),besoinsPm=num(needsByPiece.get(p.id)),net=dispo-besoinsPm;
    const daily=s.c90>0?s.c90/90:s.c365>0?s.c365/365:0;
    const couverture=daily>0?Math.max(0,Math.floor(Math.max(net,0)/daily)):null;
    const rupture=daily>0?dayStr(now+couverture*DAY):null;
    const crit=p.criticite==="Haute";
    const enough=s.n>=2;
    const minSug=enough?Math.max(Math.ceil(daily*30),crit?1:0):null;
    const maxSug=enough?Math.max(minSug+1,Math.ceil(daily*settings.couverture_cible_jours)):null;
    const seuil=Math.max(num(p.stock_min),num(p.stock_securite),num(p.point_commande),crit?1:0);
    const cible=Math.max(p.stock_max!=null&&p.stock_max!==""?num(p.stock_max):0,maxSug||0,seuil);
    const reappro=net<seuil||net<0||(couverture!=null&&couverture<15)?Math.max(0,Math.ceil(cible+besoinsPm-dispo)):0;
    const dormant=num(t.physique)>0&&(!s.lastOut||s.lastOut<dDormant)&&new Date(p.cree_le||0).getTime()<dDormant;
    const surstock=p.stock_max!=null&&p.stock_max!==""&&num(p.stock_max)>0&&num(t.physique)>num(p.stock_max);
    let sante="ok";
    if(dispo<=0&&(seuil>0||besoinsPm>0||daily>0))sante="rupture";
    else if(net<0)sante="critique";
    else if(net<seuil||(couverture!=null&&couverture<15))sante="attention";
    else if(surstock)sante="surstock";
    else if(dormant)sante="dormant";
    // État de réapprovisionnement (4 états) : case « En commande » cochée, puis urgence selon le seuil et la couverture.
    const etat=p.en_commande===true?"en_commande":reappro>0&&(dispo<=seuil||net<0||sante==="rupture")?"maintenant"
      :reappro>0||(seuil>0&&dispo<=seuil*1.5)?"bientot":"ok";
    return {piece_id:p.id,reference:p.reference,designation:p.designation,criticite:p.criticite,unite:p.unite,categorie_id:p.categorie_id,
      physique:num(t.physique),reservee:num(t.reservee),disponible:dispo,besoins_pm:besoinsPm,net,
      conso_90j:round1(s.c90),conso_12m:round1(s.c365),conso_jour:round1(daily*1000)/1000,couverture_jours:couverture,date_rupture:rupture,
      classe:abc.get(p.id)||"—",dormant,surstock,sante,seuil,
      stock_min:num(p.stock_min),stock_max:p.stock_max==null||p.stock_max===""?null:num(p.stock_max),stock_securite:num(p.stock_securite),point_commande:num(p.point_commande),
      min_suggere:minSug,max_suggere:maxSug,a_reapprovisionner:reappro,en_commande:p.en_commande===true,etat_reappro:etat,
      dernier_mouvement:s.lastMove?new Date(s.lastMove).toISOString():null};
  });
}

const SANTE_ORDER={rupture:0,critique:1,attention:2,surstock:3,dormant:4,ok:5};
export function summarize(rows,needs){
  const crit=rows.filter(r=>r.criticite==="Haute");
  const withCov=rows.filter(r=>r.couverture_jours!=null);
  return {
    pieces:rows.length,
    sante:Object.fromEntries(Object.keys(SANTE_ORDER).map(k=>[k,rows.filter(r=>r.sante===k).length])),
    taux_service_critiques:crit.length?Math.round(crit.filter(r=>r.disponible>0).length/crit.length*100):null,
    couverture_mediane:withCov.length?[...withCov.map(r=>r.couverture_jours)].sort((a,b)=>a-b)[Math.floor(withCov.length/2)]:null,
    a_reapprovisionner:rows.filter(r=>r.a_reapprovisionner>0).length,
    reappro:Object.fromEntries(["maintenant","bientot","en_commande","ok"].map(k=>[k,rows.filter(r=>r.etat_reappro===k).length])),
    dormantes:rows.filter(r=>r.dormant).length,
    abc:{A:rows.filter(r=>r.classe==="A").length,B:rows.filter(r=>r.classe==="B").length,C:rows.filter(r=>r.classe==="C").length},
    pm_a_venir:needs.length,
    pm_non_couvertes:needs.filter(n=>n.manque>0).length,
    pm_reservees:needs.filter(n=>n.statut.startsWith("Réservée")).length
  };
}
export const sortBySante=rows=>[...rows].sort((a,b)=>SANTE_ORDER[a.sante]-SANTE_ORDER[b.sante]||(a.couverture_jours??1e9)-(b.couverture_jours??1e9)||a.reference.localeCompare(b.reference));
