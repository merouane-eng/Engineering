// Indicateurs de l'effectif pour une année : personnes présentes au moins un jour dans l'année.
const jour=v=>String(v||"").slice(0,10);
const actif=r=>r.actif===true||r.actif===1||r.actif==="1"||r.actif==="true";
// Sortie : date de départ, sinon fin de contrat d'une personne inactive. null = inactif sans aucune date de sortie.
const sortie=r=>jour(r.date_depart)||(actif(r)?"9999-12-31":jour(r.date_fin_contrat)||null);

const presentsEntre=(rows,debut,fin)=>rows.filter(r=>{const s=sortie(r);return s!==null&&jour(r.date_recrutement)<=fin&&s>=debut;});
export const presentsAnnee=(rows,annee)=>presentsEntre(rows,annee+"-01-01",annee+"-12-31");

export function effectifAnnee(rows,annee,aujourdhui=new Date().toISOString().slice(0,10)){
  const fin=annee+"-12-31",enCours=String(annee)===aujourdhui.slice(0,4);
  const presents=presentsAnnee(rows,annee);
  // Année en cours : statut actuel. Année passée : encore présents au 31 décembre.
  const actifs=presents.filter(r=>enCours?actif(r):sortie(r)>fin);
  return {
    collaborateurs:presents.length,actifs:actifs.length,sortis:presents.length-actifs.length,
    cdd:presents.filter(r=>r.type_contrat==="CDD").length,cdi:presents.filter(r=>r.type_contrat==="CDI").length,
    echeances:rows.filter(r=>r.type_contrat==="CDD"&&jour(r.date_fin_contrat).startsWith(annee+"-")).length
  };
}
