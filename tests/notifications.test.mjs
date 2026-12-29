import test from "node:test";
import assert from "node:assert/strict";
import {notificationKinds,bellIntervalFor,registerNotificationRoutes,buildNotifications,pushWorthy,panneAlertFilter,pmAlertFilter} from "../server/notifications.js";
import {BELL_INTERVAL_MS,BELL_TECHNICIAN_MS,bellInterval} from "../client/src/notifications/refreshPolicy.js";

const user={nom:"R",prenom:"M",role:"admin"};
const now=new Date("2026-12-13T12:00:00");
test("Notifications PM : couleurs de tolérance et validation", () => {
  const pms=[
    {id:1,machine_tag:"A",statut:"Planifiée",date_prevue:"2026-12-13",tolerance_jours:7},
    {id:2,machine_tag:"B",statut:"Planifiée",date_prevue:"2026-12-11",tolerance_jours:7},
    {id:3,machine_tag:"C",statut:"Planifiée",date_prevue:"2026-12-08",tolerance_jours:7},
    {id:4,machine_tag:"D",statut:"Planifiée",date_prevue:"2026-12-01",tolerance_jours:7},
    {id:5,machine_tag:"E",statut:"Planifiée",date_prevue:"2026-12-20",tolerance_jours:7},
    {id:6,machine_tag:"F",statut:"Réalisée",date_prevue:"2026-12-05",responsable:"R M"},
    {id:7,machine_tag:"G",statut:"Planifiée",date_prevue:"2026-12-08",consultation_seule:true}
  ];
  const items=buildNotifications({user,pms,today:"2026-12-13",now,canValidate:()=>true});
  const keys=items.map(i=>i.cle);
  assert.deepEqual(keys.sort(),["pm-jour:1","pm-late:4","pm-urgent:3","pm-valider:6"].sort());
  assert.equal(items[0].niveau,"alert");
});
test("Notifications work orders : nouveau et ouvert > 24 h, plus de rappel à la clôture", () => {
  const pannes=[
    {id:1,wo:"W1",statut:"Open",date_creation:"2026-12-13 10:00:00",technicien:"X Y"},
    {id:2,wo:"W2",statut:"Open",date_creation:"2026-12-11 10:00:00"},
    {id:3,wo:"W3",statut:"Clôturé",date_creation:"2026-12-12 08:00:00",date_fin:"2026-12-13 09:00"},
    {id:4,wo:"W4",statut:"Open",date_creation:"2026-12-13 11:00:00",technicien:"R M"},
    {id:5,wo:"W5",statut:"Clos",date_creation:"2026-10-01 08:00:00",date_fin:"2026-10-02 09:00"}
  ];
  const keys=buildNotifications({user,pannes,today:"2026-12-13",now}).map(i=>i.cle).sort();
  assert.deepEqual(keys,["panne-24h:2","panne-new:1"]);
});
test("Push : alertes et nouveaux WO récents seulement", () => {
  assert.equal(pushWorthy({cle:"pm-late:1",niveau:"alert"},now),true);
  assert.equal(pushWorthy({cle:"pm-tol:1",niveau:"warning"},now),false);
  assert.equal(pushWorthy({cle:"panne-new:1",niveau:"info",date:"2026-12-13 11:30:00"},now),true);
  assert.equal(pushWorthy({cle:"panne-new:1",niveau:"info",date:"2026-12-13 06:00:00"},now),false);
});
test("Cloche : 10 minutes, 30 minutes pour un technicien, valeur du serveur contrôlée", () => {
  assert.equal(BELL_INTERVAL_MS,600000);
  assert.equal(bellIntervalFor({role:"admin"}),BELL_INTERVAL_MS);
  assert.equal(bellIntervalFor({role:"technicien",fonction:"Maintenance Technicien 2"}),BELL_TECHNICIAN_MS);
  assert.equal(bellInterval(1000),BELL_INTERVAL_MS);
  assert.equal(bellInterval(undefined),BELL_INTERVAL_MS);
  assert.equal(bellInterval(BELL_TECHNICIAN_MS),BELL_TECHNICIAN_MS);
});
test("Rôles : technicien PM, superviseur PM + stock, admin tout", () => {
  const kinds=u=>[...notificationKinds(u)].sort();
  assert.deepEqual(kinds({role:"technicien",fonction:"Electrical Technicien 1"}),["pm"]);
  assert.deepEqual(kinds({role:"superviseur",fonction:"Maintenance Supervisor"}),["pm","stock"]);
  assert.deepEqual(kinds({role:"technicien",fonction:"Maintenance Shift Leader"}),["pm","stock"]);
  assert.deepEqual(kinds({role:"admin"}),["pm","projet","stock","wo"]);
});
test("API : un technicien ne déclenche ni lecture des pannes ni lecture du stock", async () => {
  const reads=[],routes={};
  const app=Object.fromEntries(["get","post","delete"].map(m=>[m,(p,...h)=>{routes[m+" "+p]=h.at(-1);}]));
  registerNotificationRoutes(app,{requireAuth:null,permittedModule:()=>true,canValidatePM:()=>false,todayLocal:()=>new Date().toISOString().slice(0,10),
    supabaseRequest:async()=>[],accessManager:{resolve:async()=>({})},localTimestamp:()=>"",
    remoteModuleRows:async m=>{reads.push(m);return [];},extraItems:async(_u,k)=>{reads.push([...k].filter(x=>x!=="pm"&&x!=="wo").join("+"));return [];}});
  const call=async user=>{reads.length=0;let body;await routes["get /api/notifications"]({user},{set(){},json(b){body=b;},status(){return this;}});return body;};
  assert.equal((await call({id:"1",role:"technicien",fonction:"Maintenance Technicien 1"})).intervalle,BELL_TECHNICIAN_MS);
  assert.deepEqual(reads,["pm"]);
  await call({id:"2",role:"superviseur"});assert.deepEqual([...reads].sort(),["pm","stock"]);
  await call({id:"3",role:"admin"});assert.deepEqual([...reads].sort(),["liste","pm","stock+projet"]);
});
test("Cloche : filtres de lecture avec marge sur les règles d'alerte", () => {
  const pannes=decodeURIComponent(panneAlertFilter(now));
  assert.equal(pannes,"or=(date_creation.gte.2026-11-12,date_panne.gte.2026-11-12)");
  assert.equal(decodeURIComponent(pmAlertFilter()),"or=(statut.like.*Planifiée*,and(date_validation.is.null,or(validation_requise.is.true,date_prevue.gte.2026-12-01)))");
});
