import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {excelDate,styledEntries,tableSheet,zipEntries} from "../client/src/excel/workbook.js";
import {EXCEL_EN,excelText} from "../client/src/excel/excelI18n.js";
import {statsSheets} from "../client/src/stats/statsExcel.js";
import {trsSheets} from "../client/src/production/trsExcel.js";
import {cumuler} from "../client/src/production/trsModel.js";
import {bucketsFor,machineTable,overduePM,periodMetrics,resolveRanges,scopeData,technicianTable,timeSeries} from "../client/src/stats/statsModel.js";
import {readXlsx} from "../server/excel.js";

const file=sheets=>Buffer.from(zipEntries(styledEntries(sheets)));
const feuille=(sheets,name)=>sheets.find(s=>s.name===name);
const ligne=(sheet,label)=>sheet.rows.find(r=>r[0]?.v===label)?.map(c=>c.v);
// Pour ouvrir les fichiers dans un vrai tableur : EXPORT_DIR=/tmp node --test tests/reportsExcel.test.mjs
const garder=(name,sheets)=>process.env.EXPORT_DIR&&writeFileSync(process.env.EXPORT_DIR+"/"+name,file(sheets));

const data={units:["U1","U6"],
 machines:[{tag:"M1",designation:"Remplisseuse & <bouchage>",unite:"U1",critique:true},{tag:"M2",unite:"U1",critique:false},{tag:"M6",unite:"U6",critique:true}],
 pannes:[{id:1,wo:"9001",machine:"M1",unite:"U1",date_panne:"2026-12-05",heure_panne:"08:30:00",statut:"Clos",downtime:60,technicien:"A",probleme:"=1+1 \u0001fuite"},
  {id:2,wo:"9002",machine:"M2",unite:"U1",date_panne:"2026-12-06",statut:"Open",downtime:30},{id:3,machine:"M1",unite:"U1",date_panne:"2026-11-20",statut:"Clos",downtime:120},
  {id:4,wo:"9004",machine:"M6",unite:"U6",date_panne:"2026-12-07",statut:"Close",downtime:90}],
 operating:[{machine:"M1",date_jour:"2026-12-05",heures_marche:20,heures_planifiees:24}],
 pm:[{id:10,machine_tag:"M1",unite:"U1",date_prevue:"2026-12-02",statut:"Réalisée",frequence:"MONTHLY"},{id:11,machine_tag:"M2",unite:"U1",date_prevue:"2026-12-03",statut:"Planifiée"}],
 realisations:[{id:1,id_pm_prog:10,machine_tag:"M1",unite:"U1",date_fin:"2026-12-02",ponctualite:"À l'heure",technicien:"A"}]};
function rapport(units,extra={}){
 const ranges=resolveRanges("month",{month:"2026-12"},"2026-12-28"),scoped=scopeData(data,{units}),cur=periodMetrics(scoped,ranges.current);
 return statsSheets({ranges,cur,prev:periodMetrics(scoped,ranges.previous),monthly:timeSeries(scoped,bucketsFor(ranges.current,"month")),machines:machineTable(scoped,cur),techs:technicianTable(cur),
  overdue:overduePM(scoped,"2026-12-28"),realByPm:new Map(scoped.realisations.map(r=>[String(r.id_pm_prog),r])),scopeText:"U1",exportedAt:"28/12/2026",...extra});
}

test("Statistiques : les chiffres de l'écran, filtres compris",()=>{
 const sheets=rapport(["U1"]);garder("stats.xlsx",sheets);
 assert.deepEqual(sheets.map(s=>s.name),["Synthèse","Par mois","Machines","Pannes","Maintenance préventive","PM en retard","Techniciens"]);
 const s=sheets[0];
 assert.equal(ligne(s,"MTBF")[2],20);assert.equal(ligne(s,"MTTR")[2],60);
 assert.ok(Math.abs(ligne(s,"Disponibilité")[2]-20/21)<1e-9);
 assert.deepEqual(ligne(s,"MTTR").slice(2,5),[60,120,-0.5]);
 assert.deepEqual(ligne(s,"Pannes").slice(2,4),[2,1]);
 assert.equal(ligne(s,"PM en retard aujourd'hui")[2],overduePM(scopeData(data,{units:["U1"]}),"2026-12-28").length);
 // L'autre localisation n'entre pas, et une machine non critique n'a pas de fiabilité.
 assert.ok(!JSON.stringify(sheets).includes("9004"));
 assert.deepEqual(ligne(feuille(sheets,"Machines"),"M2").slice(6,9),["","",""]);
});
test("Statistiques : pas de feuille Techniciens sans le droit",()=>assert.ok(!feuille(rapport(["U1"],{techs:null}),"Techniciens")));
test("Statistiques en anglais",()=>{
 const sheets=rapport(["U1"],{t:excelText("en")});
 assert.deepEqual(sheets.map(s=>s.name).slice(0,3),["Summary","By month","Machines"]);
 assert.equal(ligne(feuille(sheets,"Breakdowns"),"9002")[7],"Open");
});

const base={id:1,machine_tag:"BLI-1",unite:"U2",produit:"Produit A",cadence_heure:6000,cadence_base:"min",unite_comptee:"blisters",date_jour:"2026-12-20",equipe:"matin",lot:"L1",minutes_ouverture:480,
 arrets:[{motif:"pause",minutes:60},{motif:"reglage",minutes:15}],auto:[{motif:"panne",minutes:45,compte:true},{motif:"panne",minutes:30,compte:false}],qte_totale:32400,qte_rebut:324};
const trs=(rows,extra={})=>trsSheets({rows,avant:cumuler([]),plage:{du:"2026-12-01",au:"2026-12-28"},objectif:85,nomMachine:new Map([["BLI-1","Blistereuse"]]),filtres:"U2",exportedAt:"28/12/2026",...extra});
test("TRS : cumul des temps, arrêts synchronisés, feuilles par machine, équipe et produit",()=>{
 const sheets=trs([base,{...base,id:2,equipe:"nuit",minutes_ouverture:60,arrets:[],auto:[],qte_totale:0,qte_rebut:0}]);garder("trs.xlsx",sheets);
 assert.deepEqual(sheets.map(s=>s.name),["Synthèse","Machines","Évolution","Équipes","Produits","Arrêts","Saisies"]);
 assert.ok(Math.abs(ligne(sheets[0],"TRS")[2]-320.76/480)<1e-9);
 assert.equal(ligne(sheets[0],"TRS")[3],"","pas de période précédente : case vide, jamais zéro");
 assert.equal(ligne(sheets[0],"Temps d’ouverture")[3],"");
 assert.deepEqual(ligne(feuille(sheets,"Arrêts"),"Panne machine").slice(1,4),["Arrêt non planifié",0.75,1]);
 assert.equal(feuille(sheets,"Saisies").rows.length,3);
 assert.deepEqual(feuille(sheets,"Évolution").rows[1][0],{v:excelDate("2026-12-20"),s:"date"});
});
test("TRS : écart en points avec la période précédente",()=>{
 const row=ligne(trs([base],{avant:cumuler([{...base,qte_totale:16200,qte_rebut:162}])})[0],"TRS");
 assert.ok(Math.abs(row[4]-(row[2]-row[3])*100)<1e-9);assert.ok(row[4]>0);
});

test("le fichier se relit, sans formule ni caractère interdit",()=>{
 assert.equal(excelDate("2026-12-28"),46384);assert.equal(excelDate(""),null);
 const rows=readXlsx(file([feuille(rapport(["U1"]),"Pannes")]));
 const wo=rows.find(r=>r[0]==="9001");
 assert.equal(wo[1],excelDate("2026-12-05"));assert.equal(wo[8],"=1+1 fuite");
 assert.ok(!Object.values(styledEntries(rapport(["U1"]))).some(xml=>/<f>|undefined|NaN/.test(xml)));
 assert.equal(readXlsx(file([tableSheet({name:"Vide",columns:[["A",r=>r]],rows:[]})])).length,1);
});
test("chaque libellé des rapports a son anglais",()=>{
 const same=new Set(["MTBF","MTTR","MTBF (h)","MTTR (min)","Machine","Machines","WO","PM","Date","Type","Performance"]),t=excelText("en"),missing=[];
 for(const path of ["stats/statsExcel.js","production/trsExcel.js"]){
  const source=readFileSync(new URL("../client/src/"+path,import.meta.url),"utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm,"");
  for(const [,text] of source.matchAll(/"([^"\\]*)"/g))if(/^[A-ZÀ-Ý]/.test(text)&&!/^FF[0-9A-F]{6}$/.test(text)&&!same.has(text)&&!(text in EXCEL_EN)&&t(text)===text)missing.push(text);
 }
 assert.deepEqual(missing,[]);
});
