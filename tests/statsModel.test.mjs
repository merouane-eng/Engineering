import test from "node:test";
import assert from "node:assert/strict";
import {resolveRanges,granularityFor,bucketsFor,scopeData,periodMetrics,timeSeries,variation,reliability,overduePM,technicianTable,machineTable,availabilityOf} from "../client/src/stats/statsModel.js";

const data={
 units:["U1","U6"],
 machines:[{tag:"M1",unite:"U1",critique:true},{tag:"M2",unite:"U1",critique:false},{tag:"M6",unite:"U6",critique:true}],
 pannes:[
  {id:1,machine:"M1",unite:"U1",date_panne:"2026-12-05",statut:"Clos",downtime:60,technicien:"A"},
  {id:2,machine:"M2",unite:"U1",date_panne:"2026-12-06",statut:"Close",downtime:30,technicien:"A"},
  {id:3,machine:"M1",unite:"U1",date_panne:"2026-11-20",statut:"Clôturé",downtime:120,technicien:"B"},
  {id:4,machine:"M6",unite:"U6",date_panne:"2026-12-07",statut:"Close",downtime:90}
 ],
 operating:[
  {machine:"M1",date_jour:"2026-12-05",heures_marche:20,heures_planifiees:24},
  {machine:"M2",date_jour:"2026-12-05",heures_marche:1,heures_planifiees:24},
  {machine:"M6",date_jour:"2026-12-05",heures_marche:22,heures_planifiees:24}
 ],
 pm:[
  {id:10,machine_tag:"M1",unite:"U1",date_prevue:"2026-12-02",statut:"Réalisée"},
  {id:11,machine_tag:"M2",unite:"U1",date_prevue:"2026-12-03",statut:"Planifiée"},
  {id:12,machine_tag:"M6",unite:"U6",date_prevue:"2026-12-20",statut:"Planifiée"}
 ],
 realisations:[{id:1,id_pm_prog:10,machine_tag:"M1",unite:"U1",date_fin:"2026-12-02",ponctualite:"À l'heure",technicien:"A"}]
};

test("périodes : courante, précédente de même durée et granularité",()=>{
 const r=resolveRanges("7",null,"2026-12-10");
 assert.deepEqual(r.current,{start:"2026-12-04",end:"2026-12-10"});
 assert.deepEqual(r.previous,{start:"2026-11-27",end:"2026-12-03"});
 assert.equal(granularityFor(7),"day");assert.equal(granularityFor(90),"week");assert.equal(granularityFor(365),"month");
 const c=resolveRanges("custom",{start:"2026-12-10",end:"2026-12-01"},"2026-12-10");
 assert.deepEqual(c.current,{start:"2026-12-01",end:"2026-12-10"});
 const y=resolveRanges("365",null,"2026-12-10");
 assert.deepEqual(y.current,{start:"2026-01-01",end:"2026-12-10"});
 assert.equal(bucketsFor(y.current,"month").length,12);
 assert.equal(resolveRanges("365",null,"2026-03-05").current.start,"2025-04-01");
 assert.equal(bucketsFor(r.current,"day").length,7);
});

test("« Clos », « Close » et « Clôturé » sont des pannes clôturées",()=>{
 const s=scopeData(data);const m=periodMetrics(s,{start:"2026-11-01",end:"2026-12-10"});
 assert.equal(m.pannes.length,4);assert.equal(m.closed.length,4);assert.equal(m.open,0);
});

test("disponibilité, MTBF et MTTR : machines critiques uniquement",()=>{
 const s=scopeData(data);const m=periodMetrics(s,{start:"2026-12-01",end:"2026-12-10"});
 // Critiques M1 + M6 : marche 42 h ; pannes critiques 2 (60 + 90 min)
 assert.equal(m.rel.availability,21/(21+75/60)*100);assert.equal(m.rel.mtbf,21);assert.equal(m.rel.mttr,75);
 assert.equal(m.intervention,180);assert.equal(m.pmRate,50);assert.equal(m.punctRate,100);
});

test("filtres globaux et séries alignées",()=>{
 const s=scopeData(data,{unit:"U6"});
 assert.deepEqual([...s.critical],["M6"]);
 const all=scopeData(data);const b=bucketsFor({start:"2026-12-04",end:"2026-12-10"},"day");
 const ts=timeSeries(all,b);
 assert.equal(ts.reduce((a,x)=>a+x.pannes,0),3);
 assert.equal(ts.find(x=>x.key==="2026-12-05").availability,+(42/43*100).toFixed(1));
});

test("variation, retards PM et tables",()=>{
 assert.equal(variation(120,100),20);assert.equal(variation(5,0),null);assert.equal(variation(null,3),null);
 const s=scopeData(data);
 assert.deepEqual(overduePM(s,"2026-12-10").map(p=>p.id),[11]);
 const m=periodMetrics(s,{start:"2026-11-01",end:"2026-12-10"});
 const t=technicianTable(m);assert.equal(t.find(x=>x.name==="A").wo,2);
 assert.equal(machineTable(s,m).find(x=>x.tag==="M1").pannes,2);
 assert.equal(reliability([],[],new Set()).availability,null);
});

test("resolveRanges : filtre par mois calendaire, comparé au mois précédent", async () => {
  const { resolveRanges } = await import("../client/src/stats/statsModel.js");
  const r = resolveRanges("month", { month: "2026-03" }, "2026-12-11");
  assert.deepEqual(r.current, { start: "2026-03-01", end: "2026-03-31" });
  assert.deepEqual(r.previous, { start: "2026-02-01", end: "2026-02-28" });
  const now = resolveRanges("month", { month: "2026-12" }, "2026-12-11");
  assert.deepEqual(now.current, { start: "2026-12-01", end: "2026-12-11" });
  assert.deepEqual(now.previous, { start: "2026-11-01", end: "2026-11-30" });
});

test("scopeData : plusieurs localisations d'un même groupe", async () => {
  const { scopeData } = await import("../client/src/stats/statsModel.js");
  const data = { units: ["U1", "U4", "U2"], machines: [{ tag: "A", unite: "U1" }, { tag: "B", unite: "U4" }, { tag: "C", unite: "U2" }],
    pannes: [{ unite: "U1", machine: "A" }, { unite: "U4", machine: "B" }, { unite: "U2", machine: "C" }], pm: [], realisations: [], operating: [] };
  const scoped = scopeData(data, { units: ["U1", "U4"] });
  assert.equal(scoped.pannes.length, 2);
  assert.deepEqual(scoped.assets.map(m => m.tag), ["A", "B"]);
});

import {paretoMachines,panneHeatmap,panneHour,median} from "../client/src/stats/statsModel.js";

test("Pareto : tri par temps d'arrêt et cumul en %",()=>{
 const rows=[{tag:"A",minutes:60,pannes:1},{tag:"B",minutes:180,pannes:2},{tag:"C",minutes:0,pannes:1},{tag:"D",minutes:60,pannes:1}];
 const p=paretoMachines(rows);
 assert.deepEqual(p.map(x=>x.name),["B","A","D"]);
 assert.equal(p[0].hours,3);assert.equal(p[0].cumPct,60);assert.equal(p[2].cumPct,100);
});

test("Carte de chaleur : jour de la semaine (lundi = 0) et heure",()=>{
 assert.equal(panneHour("09:30"),9);assert.equal(panneHour("7h"),7);assert.equal(panneHour(""),null);assert.equal(panneHour("25:00"),null);
 const h=panneHeatmap([{date_panne:"2026-12-14",heure_panne:"09:00"},{date_panne:"2026-12-14",heure_panne:"09:45"},{date_panne:"2026-12-20",heure_panne:"23:10"},{date_panne:"2026-12-15",heure_panne:""}]);
 assert.equal(h.grid[0][9],2);assert.equal(h.grid[6][23],1);assert.equal(h.counted,3);assert.equal(h.skipped,1);assert.equal(h.max,2);
 assert.equal(h.byDay[0],2);assert.equal(h.byHour[9],2);
});

test("Médiane",()=>{assert.equal(median([3,1,2]),2);assert.equal(median([4,1,2,3]),2.5);assert.equal(median([]),null);});

test("disponibilité = MTBF / (MTBF + MTTR), MTTR en minutes converti en heures",()=>{
 const v=availabilityOf({run:450,pannes:11,closed:11,closedMinutes:1258});
 assert.equal(+v.toFixed(1),95.5);
 assert.equal(availabilityOf({run:100,pannes:0,closed:0,closedMinutes:0}),100);
 assert.equal(availabilityOf({run:0,pannes:2,closed:2,closedMinutes:60}),null);
 assert.equal(availabilityOf({run:0,pannes:2,closed:2,closedMinutes:60,readings:true}),0);
 assert.equal(availabilityOf({run:100,pannes:1,closed:0,closedMinutes:0}),null);
});
