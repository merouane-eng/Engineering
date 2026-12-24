// Unités qui se mesurent (mètre, litre, kilogramme…) : quantités à virgule. Unités qui se comptent (pièce, kit…) : nombres entiers.
const MESURES=new Set(["m","ml","m2","m3","mm","cm","dm","km","metre","metre lineaire","metre carre","metre cube","centimetre","millimetre","kilometre",
  "l","cl","dl","hl","litre","millilitre","centilitre","decilitre","hectolitre","kg","g","mg","t","gramme","milligramme","kilo","kilogramme","tonne",
  "h","heure","gallon","pouce","pied"]);
const simple=v=>String(v??"").replace(/²/g,"2").replace(/³/g,"3").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\./g,"").trim();
export function uniteDecimale(unite){
  const u=simple(unite);
  return MESURES.has(u)||MESURES.has(u.replace(/s\b/g,""));
}
// Au plus 2 chiffres après la virgule, comme l'affichage du stock. Les calculs du navigateur sont arrondis de la même façon.
export const arrondi=v=>Math.round((Number(v)||0)*100)/100;
export const quantiteValide=(v,unite)=>{const n=Number(String(v).replace(",","."));return Number.isFinite(n)&&(uniteDecimale(unite)?Math.abs(n-arrondi(n))<1e-9:Number.isInteger(n));};
// Réglages d'un champ de quantité. zero : la quantité 0 est permise (comptage, sortie partielle).
export const champQuantite=(unite,zero=false)=>uniteDecimale(unite)?{min:zero?"0":"0.01",step:"0.01",inputMode:"decimal"}:{min:zero?"0":"1",step:"1",inputMode:"numeric"};
