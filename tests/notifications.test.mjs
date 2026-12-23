import test from "node:test";
import assert from "node:assert/strict";
import {buildNotifications,pushWorthy,panneAlertFilter,pmAlertFilter} from "../server/notifications.js";
import {BELL_INTERVAL_MS,shouldRefreshOnReturn} from "../client/src/notifications/refreshPolicy.js";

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
  assert.deepEqual(keys.sort(),["pm-jour:1","pm-late:4","pm-tol:2","pm-urgent:3","pm-valider:6"].sort());
  assert.equal(items[0].niveau,"alert");
});
test("Notifications work orders : nouveau, ouvert > 24 h, clôturé", () => {
  const pannes=[
    {id:1,wo:"W1",statut:"Open",date_creation:"2026-12-13 10:00:00",technicien:"X Y"},
    {id:2,wo:"W2",statut:"Open",date_creation:"2026-12-11 10:00:00"},
    {id:3,wo:"W3",statut:"Clôturé",date_creation:"2026-12-12 08:00:00",date_fin:"2026-12-13 09:00"},
    {id:4,wo:"W4",statut:"Open",date_creation:"2026-12-13 11:00:00",technicien:"R M"},
    {id:5,wo:"W5",statut:"Clos",date_creation:"2026-10-01 08:00:00",date_fin:"2026-10-02 09:00"}
  ];
  const keys=buildNotifications({user,pannes,today:"2026-12-13",now}).map(i=>i.cle).sort();
  assert.deepEqual(keys,["panne-24h:2","panne-close:3","panne-new:1"]);
});
test("Push : alertes et nouveaux WO récents seulement", () => {
  assert.equal(pushWorthy({cle:"pm-late:1",niveau:"alert"},now),true);
  assert.equal(pushWorthy({cle:"pm-tol:1",niveau:"warning"},now),false);
  assert.equal(pushWorthy({cle:"panne-new:1",niveau:"info",date:"2026-12-13 11:30:00"},now),true);
  assert.equal(pushWorthy({cle:"panne-new:1",niveau:"info",date:"2026-12-13 06:00:00"},now),false);
});
test("Cloche : 5 minutes entre deux vérifications, mise à jour au retour après 1 minute", () => {
  assert.equal(BELL_INTERVAL_MS,300000);
  assert.equal(shouldRefreshOnReturn(1000,1000+59000),false);
  assert.equal(shouldRefreshOnReturn(1000,1000+60000),true);
});
test("Cloche : filtres de lecture avec marge sur les règles d'alerte", () => {
  const pannes=decodeURIComponent(panneAlertFilter(now));
  assert.equal(pannes,"or=(date_creation.gte.2026-11-12,date_panne.gte.2026-11-12,date_fin.gte.2026-12-10,date_modification.gte.2026-12-10)");
  assert.equal(decodeURIComponent(pmAlertFilter()),"or=(statut.like.*Planifiée*,and(date_validation.is.null,or(validation_requise.is.true,date_prevue.gte.2026-12-01)))");
});
