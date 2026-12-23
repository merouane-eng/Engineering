// Mode d'achat : bagage personnel ou expédition pour l'importé, cash ou supply chain pour le local.
const MODES_ACHAT={"Importée":["Bagage personnel","Expédition"],"Locale":["Cash","Supply chain"]};
const LABELS={"Bagage personnel":"Bagage personnel","Expédition":"Par expédition","Cash":"Cash","Supply chain":"Par la supply chain","Acheteur":"Par acheteur"};

export const modesFor=origine=>MODES_ACHAT[origine]||Object.values(MODES_ACHAT).flat();
// Ancienne valeur « Acheteur » (avant le 23 déc 2026) : elle devient le mode correspondant à l'origine de la pièce.
export const modeCourant=(mode,origine)=>mode==="Acheteur"&&MODES_ACHAT[origine]?MODES_ACHAT[origine][1]:mode||"";
export const modeLabel=(mode,origine)=>{const m=modeCourant(mode,origine);return LABELS[m]||m;};
