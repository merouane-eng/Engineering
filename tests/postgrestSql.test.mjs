import test from "node:test";
import assert from "node:assert/strict";
import {buildQuery,splitTop} from "../server/postgrestSql.js";
import {makeMeta} from "../server/neonDatabase.js";

const meta=makeMeta({
  pk:{machines:["id"],notifications_etat:["effectif_id","cle"]},
  fk:[{child:"prj_jalons",parent:"prj_projets",from:["projet_id"],to:["id"]}],
  fn:{stk_appliquer:{returnsSet:false,composite:false,args:{p_ops:"jsonb",p_utilisateur:"jsonb"}}}
});

test("découpe au premier niveau en respectant parenthèses et guillemets",()=>{
  assert.deepEqual(splitTop('a,b(c,d),"e,f"'),["a","b(c,d)",'"e,f"']);
});

test("GET : colonnes, filtres, tri, pagination, valeurs en paramètres",()=>{
  const r=buildQuery("pm_programmees","GET","?select=id,frequence&statut=eq.Planifi%C3%A9e&date_prevue=lt.2027-01-23&order=date_prevue.desc,id.desc&limit=500&offset=1000",undefined,undefined,meta);
  assert.match(r.text,/SELECT t0\."id", t0\."frequence" FROM "pm_programmees" t0 WHERE t0\."statut" = \$1 AND t0\."date_prevue" < \$2 ORDER BY t0\."date_prevue" DESC, t0\."id" DESC LIMIT 500 OFFSET 1000/);
  assert.deepEqual(r.values,["Planifiée","2027-01-23"]);
  assert.equal(r.mode,"rows");
});

test("or/and imbriqués, like, is, in, not.in",()=>{
  const r=buildQuery("pm_programmees","GET","?select=*&or=(statut.like.*Planifi%C3%A9e*,and(date_validation.is.null,or(validation_requise.is.true,date_prevue.gte.2026-12-01)))&machine=in.(A,%22B,C%22)&statut=not.in.(x)",undefined,undefined,meta);
  assert.match(r.text,/\(t0\."statut"::text LIKE \$1 OR \(t0\."date_validation" IS NULL AND \(t0\."validation_requise" IS TRUE OR t0\."date_prevue" >= \$2\)\)\)/);
  assert.match(r.text,/t0\."machine" = ANY\(\$3\)/);
  assert.match(r.text,/NOT \(t0\."statut" = ANY\(\$4\)\)/);
  assert.deepEqual(r.values,["%Planifiée%","2026-12-01",["A","B,C"],["x"]]);
});

test("relation parent(colonnes) par clé étrangère",()=>{
  const r=buildQuery("prj_jalons","GET","?select=id,prj_projets(reference,archive)",undefined,undefined,meta);
  assert.match(r.text,/FROM "prj_projets" r0_prj_projets WHERE r0_prj_projets\."id" = t0\."projet_id" LIMIT 1\) x\) AS "prj_projets"/);
  assert.throws(()=>buildQuery("machines","GET","?select=id,pannes(id)",undefined,undefined,meta),/PGRST200/);
});

test("noms dangereux refusés",()=>{
  assert.throws(()=>buildQuery('machines";drop table x;--',"GET","",undefined,undefined,meta),/Nom invalide/);
  assert.throws(()=>buildQuery("machines","GET","?select=id&order=id;drop",undefined,undefined,meta),/invalide/);
});

test("POST upsert sur on_conflict, retour des lignes",()=>{
  const r=buildQuery("notifications_etat","POST","?on_conflict=effectif_id,cle",[{effectif_id:"u",cle:"a",lu_at:"t"}],"resolution=merge-duplicates,return=representation",meta);
  assert.match(r.text,/ON CONFLICT \("effectif_id", "cle"\) DO UPDATE SET "lu_at" = EXCLUDED\."lu_at" RETURNING t0\.\*/);
  assert.equal(r.mode,"rows");
  const minimal=buildQuery("machines","POST","",{tag:"A"},"return=minimal",meta);
  assert.equal(minimal.mode,"none");
  assert.doesNotMatch(minimal.text,/RETURNING/);
});

test("PATCH et DELETE filtrés ; DELETE sans filtre refusé",()=>{
  const p=buildQuery("machines","PATCH","?id=eq.4",{actif:0},"return=representation",meta);
  assert.match(p.text,/UPDATE "machines" t0 SET "actif" = s\."actif" FROM json_populate_record\(NULL::"machines", \$1::json\) s WHERE t0\."id" = \$2/);
  assert.throws(()=>buildQuery("machines","DELETE","?select=id",undefined,undefined,meta),/sans filtre/);
});

test("RPC : arguments nommés typés, JSON pour jsonb",()=>{
  const r=buildQuery("rpc/stk_appliquer","POST","",{p_ops:[{a:1}],p_utilisateur:{id:2}},undefined,meta);
  assert.equal(r.text,'SELECT to_json("stk_appliquer"("p_ops" => $1::jsonb, "p_utilisateur" => $2::jsonb)) AS r');
  assert.deepEqual(r.values,['[{"a":1}]','{"id":2}']);
  assert.throws(()=>buildQuery("rpc/inconnue","POST","",{},undefined,meta),/PGRST202/);
});
