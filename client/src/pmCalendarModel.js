// Outils purs du calendrier : les PM restent attachées à leur date PRÉVUE.
// Le nom de l'intervenant provient exclusivement des réalisations effectivement enregistrées.
export const isoDay=value=>{
  const s=String(value||"").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(0,10):"";
};
export const validDay=value=>{
  const day=isoDay(value);
  if(!day)return "";
  const d=new Date(day+"T12:00:00");
  return !Number.isNaN(d.getTime())&&[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")===day?day:"";
};
export const monthKey=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0")].join("-");
export const monthFromKey=key=>{
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(key)))return new Date(new Date().getFullYear(),new Date().getMonth(),1);
  return new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1);
};
export const moveMonth=(key,delta)=>{
  const d=monthFromKey(key);return monthKey(new Date(d.getFullYear(),d.getMonth()+delta,1));
};
export const gridDays=key=>{
  const d=monthFromKey(key);
  const first=new Date(d.getFullYear(),d.getMonth(),1);
  const shift=(first.getDay()+6)%7; // Lundi : premier jour
  const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  const count=Math.ceil((shift+last)/7)*7;
  return Array.from({length:count},(_,i)=>{
    const dt=new Date(d.getFullYear(),d.getMonth(),i-shift+1);
    const date=[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,"0"),String(dt.getDate()).padStart(2,"0")].join("-");
    return {date,number:dt.getDate(),inMonth:dt.getMonth()===d.getMonth()};
  });
};
const normalize=v=>String(v||"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const isPMDone=row=>["realisee","realise","done","completed"].includes(normalize(row?.statut));
export const pmStatus=(row,today)=>{
  if(isPMDone(row))return "done";
  const state=normalize(row?.statut);
  if(["annulee","annule","cancelled","canceled"].includes(state))return "cancelled";
  if(["reportee","reporte","postponed"].includes(state))return "postponed";
  const day=validDay(row?.date_prevue);
  if(!day||!today||today<day)return "planned";
  // Fenêtre de tolérance : de la date prévue à date prévue + tolérance (7 jours par défaut).
  // Orange dans la tolérance, rouge 3 jours avant l'expiration, rouge foncé une fois expirée.
  const expiry=pmToleranceEnd(row);
  if(today>expiry)return "late";
  if(today>=addDays(expiry,-3))return "urgent";
  return "tolerance";
};
export const addDays=(day,delta)=>{
  const d=new Date(day+"T12:00:00");d.setDate(d.getDate()+delta);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
};
export const pmTolerance=row=>{const n=Number(row?.tolerance_jours);return Number.isFinite(n)&&n>=0&&String(row?.tolerance_jours??"")!==""?Math.round(n):7;};
export const pmToleranceEnd=row=>addDays(validDay(row?.date_prevue),pmTolerance(row));
// Ponctualité d'une réalisation : à l'heure dans la fenêtre date prévue ± tolérance, sinon en retard ou en avance.
export const pmPunctuality=(row,end)=>{
  const due=validDay(row?.date_prevue),day=validDay(end);
  if(!due||!day)return "";
  const n=pmTolerance(row);
  return day>addDays(due,n)?"En retard":day<addDays(due,-n)?"En avance":"À l'heure";
};
// Les réalisations saisies dans l'application étaient toutes enregistrées « À l'heure » (avant le 28 déc. 2026) :
// leur ponctualité est recalculée à la lecture. Les autres sources gardent la valeur enregistrée.
export const realizationPunctuality=(realization,pm)=>
  (realization?.source==="web"&&pmPunctuality({date_prevue:pm?.date_prevue||realization.date_prevue,tolerance_jours:pm?.tolerance_jours},realization.date_fin))||realization?.ponctualite||"";
// Une PM n'a qu'une réalisation : en cas de double envoi, seule la dernière est comptée.
export const uniqueRealizations=items=>{
  const last=new Map(),free=[];
  const stamp=r=>String(r.date_fin||r.date_debut||"");
  for(const r of items||[]){
    const id=String(r?.id_pm_prog??"");if(!id){free.push(r);continue;}
    const prev=last.get(id);
    if(!prev||stamp(r)>stamp(prev)||(stamp(r)===stamp(prev)&&Number(r.id)>Number(prev.id)))last.set(id,r);
  }
  return [...last.values(),...free];
};
// PM en retard : tolérance dépassée, non réalisée et non annulée (même règle que le calendrier et les notifications).
export const isPMOverdue=(row,today)=>{
  if(isPMDone(row)||["non conforme","annulee","annule","cancelled","canceled"].includes(normalize(row?.statut)))return false;
  return Boolean(validDay(row?.date_prevue))&&today>pmToleranceEnd(row);
};
export const isPMAlert=state=>state==="urgent"||state==="late";
export const initials=value=>{
  const words=String(value||"").trim().split(/\s+/).filter(Boolean);
  return words.slice(0,2).map(w=>w[0]?.toLocaleUpperCase("fr")||"").join("")||"✓";
};
export const realizationIndex=items=>{
  const map=new Map();
  for(const r of items||[]){
    const id=String(r?.id_pm_prog??"");if(!id)continue;
    const last=map.get(id);
    const stamp=String(r.date_fin||r.date_debut||r.date_creation||"");
    if(!last||stamp>last.stamp)map.set(id,{name:String(r.technicien||"").trim(),date:validDay(r.date_fin)||validDay(r.date_debut)||validDay(r.date_creation),stamp,
      id:r.id,debut:String(r.date_debut||""),fin:String(r.date_fin||""),commentaire:String(r.commentaire||"")});
  }
  return map;
};
export const mergeRealizations=(items,realizations)=>{
  const index=realizationIndex(realizations);
  return (items||[]).map(pm=>{
    const realized=index.get(String(pm.id));
    return {...pm,realisation_technicien:realized?.name||"",realisation_date:realized?.date||"",
      realisation_id:realized?.id??null,realisation_debut:realized?.debut||"",realisation_fin:realized?.fin||"",realisation_commentaire:realized?.commentaire||""};
  });
};

// Validation des PM par leur responsable (exigence d'audit), appliquée à partir de décembre 2026.
// Les PM réalisées avant cette date sont considérées comme validées par leur responsable.
export const PM_VALIDATION_START="2026-12-01";
export const pmRealizedDay=row=>String(row?.realisation_date||row?.date_prevue||"").slice(0,10);
export const pmNeedsValidation=row=>isPMDone(row)&&!row?.date_validation&&
  (Boolean(row?.validation_requise)||pmRealizedDay(row)>=PM_VALIDATION_START);
export const pmValidatedBeforeRule=row=>isPMDone(row)&&!row?.date_validation&&!pmNeedsValidation(row);
