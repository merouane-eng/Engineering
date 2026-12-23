// Filtres du module Effectif : une seule règle pour la liste, les cartes et les graphes.
import {SITES,localisationSite,localisationName} from "./locationModel.js";

const vrai=v=>v===true||v===1||v==="1"||v==="true";
const propre=v=>String(v||"").trim();
// Comparaison sans accents, majuscules ni espaces en trop (« Black utilities technicien 2 » = « Black Utilities Technicien 2 »).
export const cle=v=>propre(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ");
const memes=(a,b)=>cle(a)===cle(b);
const unites=r=>Array.isArray(r.units)?r.units:[];
export const nomLocalisation=u=>localisationName(u,{withSite:true});

// Une seule entrée par valeur, avec l'écriture la plus fréquente.
export function options(valeurs){
  const groupes=new Map();
  for(const v of valeurs.map(propre).filter(Boolean)){
    const g=groupes.get(cle(v))||new Map();g.set(v,(g.get(v)||0)+1);groupes.set(cle(v),g);
  }
  return [...groupes.values()].map(g=>[...g].sort((a,b)=>b[1]-a[1])[0][0]).sort((a,b)=>a.localeCompare(b,"fr"));
}
export function sitesDe(r){
  if(vrai(r.toutes_unites))return SITES;
  const codes=unites(r);
  if(codes.length)return SITES.filter(s=>codes.some(u=>localisationSite(u)===s));
  return SITES.filter(s=>propre(r.site).includes(s));
}
// Chaque mot saisi doit se trouver dans la fiche, dans n'importe quel ordre.
export function rechercheOk(r,texte){
  const mots=cle(texte).split(" ").filter(Boolean);
  if(!mots.length)return true;
  const fiche=cle([r.matricule,r.nom,r.prenom,r.initiale,r.service,r.fonction,r.type_contrat,...unites(r),...unites(r).map(nomLocalisation)].join(" "));
  return mots.every(m=>fiche.includes(m));
}
const TESTS={
  site:(r,v)=>sitesDe(r).includes(v),
  service:(r,v)=>memes(r.service,v),
  fonction:(r,v)=>memes(r.fonction,v),
  localisation:(r,v)=>vrai(r.toutes_unites)||unites(r).some(u=>memes(nomLocalisation(u),v)),
  statut:(r,v)=>v==="all"||(v==="active")===vrai(r.actif),
  recherche:rechercheOk
};
export const filtrer=(rows,filtres)=>rows.filter(r=>Object.entries(filtres).every(([k,v])=>!v||TESTS[k](r,v)));

// Localisations proposées : celles du site choisi ; toutes si une personne couvre toutes les localisations.
export function optionsLocalisation(rows,site,toutes=[]){
  const codes=rows.flatMap(unites).concat(rows.some(r=>vrai(r.toutes_unites))?toutes:[]);
  return options(codes.filter(u=>!site||localisationSite(u)===site).map(nomLocalisation));
}
