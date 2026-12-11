// Modèle de présentation : les colonnes historiques "unite" restent inchangées
// pour préserver les liens Machines / Pannes / PM / Effectif / Operating Time.
// Les localisations communes à deux sites portent un code interne distinct.
export const SITES=["Site 01","Site 02"];
export const LOCALISATION_CODES=[
 {code:"MICROBIOLOGIE__S01",label:"Microbiologie",site:"Site 01"},
 {code:"MICROBIOLOGIE__S02",label:"Microbiologie",site:"Site 02"},
 {code:"QC__S01",label:"QC",site:"Site 01"},
 {code:"QC__S02",label:"QC",site:"Site 02"},
 {code:"TRAITEMENT_EAU__S01",label:"Traitement d’eau",site:"Site 01"},
 {code:"TRAITEMENT_EAU__S02",label:"Traitement d’eau",site:"Site 02"},
 {code:"CLIMATISATION__S01",label:"Climatisation",site:"Site 01"},
 {code:"TRAITEMENT_AIR__S01",label:"Traitement d’air",site:"Site 01"},
 {code:"TRAITEMENT_AIR__S02",label:"Traitement d’air",site:"Site 02"},
 {code:"BLACK_UTILITIES__S01",label:"Black utilities",site:"Site 01"},
 {code:"BLACK_UTILITIES__S02",label:"Black utilities",site:"Site 02"},
 {code:"CLEAN_UTILITIES__S01",label:"Clean utilities",site:"Site 01"},
 {code:"CLEAN_UTILITIES__S02",label:"Clean utilities",site:"Site 02"},
 {code:"INSTRUMENTATIONS__S01",label:"Instrumentation",site:"Site 01"},
 {code:"INSTRUMENTATIONS__S02",label:"Instrumentation",site:"Site 02"},
 {code:"ELECTRICIEN__S01",label:"Électricité",site:"Site 01"},
 {code:"ELECTRICITE__S02",label:"Électricité",site:"Site 02"},
 {code:"SG01",label:"Services généraux 01",site:"Site 01"},
 {code:"SG02",label:"Services généraux 02",site:"Site 02"}
];

// Classement demandé par Merouane (11 déc 2026) : groupes métier, dans cet ordre.
// Les codes historiques (colonne unite) ne changent pas ; seul l'affichage est regroupé.
export const LOCALISATION_GROUPS=[
 {id:"sterile",label:"Stérile",codes:["U1","U4","U5","U6"]},
 {id:"osd",label:"OSD",codes:["U2","U3-1","U3-2"]},
 {id:"electricite",label:"Électricité",codes:["ELECTRICIEN__S01","ELECTRICITE__S01","ELECTRICIEN__S02","ELECTRICITE__S02"],match:/^ELECTRIC/},
 {id:"instrumentation",label:"Instrumentation",codes:["INSTRUMENTATIONS__S01","INSTRUMENTATION__S01","INSTRUMENTATIONS__S02","INSTRUMENTATION__S02"],match:/^INSTRUMENT/},
 {id:"climatisation",label:"Climatisation",codes:["CLIMATISATION__S01","CLIMATISATION__S02"],match:/^CLIMATIS/},
 {id:"services",label:"Services généraux",codes:["SG01","SG02"],match:/^(SG0?[12]|SERVICES?_GENERAUX)/},
 {id:"microbiologie",label:"Microbiologie",codes:["MICROBIOLOGIE__S01","MICROBIOLOGIE__S02"],match:/^MICROBIO/},
 {id:"qc",label:"QC",codes:["QC__S01","QC__S02"],match:/^QC/},
 {id:"utilities",label:"Utilities",codes:["BLACK_UTILITIES__S01","BLACK_UTILITIES__S02","CLEAN_UTILITIES__S01","CLEAN_UTILITIES__S02",
  "TRAITEMENT_AIR__S01","TRAITEMENT_AIR__S02","TRAITEMENT_EAU__S01","TRAITEMENT_EAU__S02"],match:/UTILIT|^TRAITEMENT/}
];
const OTHER_GROUP={id:"autres",label:"Autres",codes:[]};
const aliases=new Map(LOCALISATION_CODES.map(x=>[x.code,x]));
// Une seule identité métier pour « Traitement d’eau » : anciennes graphies,
// apostrophes et codes générés automatiquement restent compatibles en lecture.
export function canonicalLocalisationCode(value){
 const raw=String(value||"").trim();
 const m=raw.match(/^(.*?)(?:__S0?([12]))?$/i);
 const stem=(m?.[1]||raw).normalize("NFD").replace(/[\u0300-\u036f]/g,"")
   .toUpperCase().replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"");
 if(["TRAITEMENT_EAU","TRAITEMENT_D_EAU","TRAITEMENT_DEAU"].includes(stem))
   return "TRAITEMENT_EAU__S0"+(m?.[2]||"1");
 return raw;
}
export function localisationSite(code){
 const c=canonicalLocalisationCode(code);
 const special=aliases.get(c);if(special)return special.site;
 if(/__S02$/i.test(c)||/^(U6|U06|SG02)$/i.test(c))return "Site 02";
 return "Site 01";
}
export function localisationLabel(code){
 const value=canonicalLocalisationCode(code);
 const known=aliases.get(value);if(known)return known.label;
 return value.replace(/__S0[12]$/i,"").replaceAll("_"," ").trim();
}
export function localisationName(code,{withSite=false}={}){
 if(!code)return "—";
 const name=localisationLabel(code);
 return withSite?name+" · "+localisationSite(code):name;
}
export function localisationCode(label,site){
 const clean=String(label||"").trim();
 if(!clean||!SITES.includes(site))throw new Error("Localisation et site obligatoires.");
 const existing=LOCALISATION_CODES.find(v=>v.site===site&&v.label.toLowerCase()===clean.toLowerCase());
 if(existing)return existing.code;
 if(/^(U[0-9]+(?:-[0-9]+)?|SG0[12])$/i.test(clean))return clean.toUpperCase();
 const slug=clean.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase()
  .replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"");
 if(["TRAITEMENT_EAU","TRAITEMENT_D_EAU","TRAITEMENT_DEAU"].includes(slug)) return "TRAITEMENT_EAU__"+(site==="Site 02"?"S02":"S01");
 if(!slug||slug.length>90)throw new Error("Nom de localisation invalide.");
 return slug+"__"+(site==="Site 02"?"S02":"S01");
}
export function localisationGroup(code){
 const c=canonicalLocalisationCode(code);
 const stem=c.toUpperCase().replace(/__S0[12]$/,"");
 const index=LOCALISATION_GROUPS.findIndex(g=>g.codes.includes(c)||g.match?.test(stem));
 return index<0?{...OTHER_GROUP,order:LOCALISATION_GROUPS.length}:{...LOCALISATION_GROUPS[index],order:index};
}
/** Tri : ordre des groupes, puis ordre défini dans le groupe, puis site, puis nom. */
export function compareLocalisations(a,b){
 const ga=localisationGroup(a),gb=localisationGroup(b);
 if(ga.order!==gb.order)return ga.order-gb.order;
 const ia=ga.codes.indexOf(canonicalLocalisationCode(a)),ib=gb.codes.indexOf(canonicalLocalisationCode(b));
 if(ia!==ib)return (ia<0?999:ia)-(ib<0?999:ib);
 return localisationSite(a).localeCompare(localisationSite(b))||localisationLabel(a).localeCompare(localisationLabel(b),"fr");
}
export function sortLocalisations(codes){
 return [...new Set((codes||[]).filter(Boolean).map(canonicalLocalisationCode))].sort(compareLocalisations);
}
/** Regroupe des codes : [{id,label,items:[code…]}] dans l'ordre métier. */
export function groupLocalisations(codes){
 const groups=new Map();
 for(const code of sortLocalisations(codes)){
  const g=localisationGroup(code);
  if(!groups.has(g.id))groups.set(g.id,{id:g.id,label:g.label,items:[]});
  groups.get(g.id).items.push(code);
 }
 return [...groups.values()];
}
export function localisationsForSite(codes,site){
 return sortLocalisations((codes||[]).map(canonicalLocalisationCode).filter(c=>!site||localisationSite(c)===site));
}
