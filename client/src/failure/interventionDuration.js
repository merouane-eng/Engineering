// Contrôle de la durée d'intervention d'une panne (demande de Merouane, 28 déc 2026).
// Une date de fin mal saisie fausse le MTTR et la disponibilité. Partagé par le formulaire et le serveur.
export const LONG_INTERVENTION_MINUTES=24*60;

const toTime=value=>{
  const match=/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(value||"").trim());
  return match?Date.parse(match[1]+"T"+match[2]+":00Z"):NaN;
};

/** Minutes entre début et fin (négatif si la fin précède le début), null si une date manque ou est illisible. */
export function interventionMinutes(start,end){
  const a=toTime(start),b=toTime(end);
  return Number.isNaN(a)||Number.isNaN(b)?null:Math.round((b-a)/60000);
}
export const endsBeforeStart=(start,end)=>{const m=interventionMinutes(start,end);return m!==null&&m<0;};
export const isLongIntervention=(start,end)=>{const m=interventionMinutes(start,end);return m!==null&&m>LONG_INTERVENTION_MINUTES;};
/** 36060 → « 601 h », 1482 → « 24 h 42 min ». */
export const durationLabel=minutes=>{const h=Math.floor(minutes/60),m=minutes%60;return h+" h"+(m?" "+m+" min":"");};
