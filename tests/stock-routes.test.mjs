// Parcours API du module Stock avec une base PostgREST simulée en mémoire
// (la fonction SQL stk_appliquer est testée directement dans Supabase).
import test from "node:test";
import assert from "node:assert/strict";
import {consoOrigine,registerStockRoutes,computeCosts,STOCK_TABLES,stockMethods} from "../server/stock.js";
import {permissionAllowed,isAdmin,resolvePermissions,stockDemandeSeule} from "../client/src/accessPolicy.js";
import {makeXlsx,readXlsx} from "../server/excel.js";
import {bonRights} from "../server/stockBons.js";

function fakeDb(seed){
  const db=JSON.parse(JSON.stringify(seed)),seq={},rpcCalls=[];
  const parse=v=>{v=decodeURIComponent(v);const m=v.match(/^(eq|gte|lt|in|cs|like)\.(.*)$/);if(!m)throw new Error("filtre invalide "+v);
    if(m[1]==="in"){if(!/^\(.*\)$/.test(m[2]))throw new Error("in invalide "+v);return {op:"in",val:m[2].slice(1,-1).split(",").map(x=>x.replace(/^"|"$/g,""))};}
    return {op:m[1],val:m[2]};};
  const match=(row,filters)=>filters.every(([k,f])=>{const x=row[k];
    if(f.op==="eq")return String(x)===f.val;if(f.op==="in")return f.val.includes(String(x));
    if(f.op==="cs")return JSON.parse(f.val).every(w=>(x||[]).some(d=>Object.entries(w).every(([a,b])=>d[a]===b)));
    if(f.op==="like")return String(x).startsWith(f.val.replace("*",""));if(f.op==="gte")return String(x)>=f.val;if(f.op==="lt")return String(x)<f.val;return false;});
  async function request(table,{method="GET",query="",body}={}){
    if(table==="rpc/stk_appliquer"){rpcCalls.push(body);return applyOps(body);}
    if(table==="rpc/stk_ranger"){const s=e=>db.stk_soldes.find(x=>x.piece_id===body.p_piece&&x.magasin_id===body.p_magasin&&x.emplacement_id===e);
      if(!s(body.p_vers))db.stk_soldes.push({piece_id:body.p_piece,magasin_id:body.p_magasin,emplacement_id:body.p_vers,qte_physique:0,qte_reservee:0});
      s(body.p_depuis).qte_physique-=body.p_quantite;s(body.p_vers).qte_physique+=body.p_quantite;return body.p_quantite;}
    if(!query.startsWith("?")&&query)throw new Error("query");
    // Même refus que supabaseRequest dans server.js.
    if(STOCK_TABLES.includes(table)&&!stockMethods(table).split(" ").includes(method))throw new Error("Opération Supabase non configurée : "+method+" "+table);
    const params=new URLSearchParams(query.slice(1)),filters=[];
    for(const [k,v] of params){if(["select","order","limit","offset","on_conflict"].includes(k))continue;filters.push([k,parse(v)]);}
    const rows=db[table]||(db[table]=[]);
    if(method==="GET"){let out=rows.filter(r=>match(r,filters));const lim=Number(params.get("limit"));const off=Number(params.get("offset")||0);
      out=out.slice(off,lim?off+lim:undefined);return out.map(r=>({...r}));}
    if(method==="POST"){const list=(Array.isArray(body)?body:[body]).map(b=>{const r={...(table.startsWith("stk_")&&!("id" in b)&&table!=="stk_magasin_unites"?{id:(seq[table]=(seq[table]||100)+1)}:{}),cree_le:new Date().toISOString(),...b};rows.push(r);return r;});return list;}
    if(method==="PATCH"){const hit=rows.filter(r=>match(r,filters));hit.forEach(r=>Object.assign(r,body));return hit.map(r=>({...r}));}
    if(method==="DELETE"){db[table]=rows.filter(r=>!match(r,filters));return null;}
  }
  // Moteur simplifié : suffisant pour vérifier l'orchestration des routes.
  function applyOps({p_ops,p_transition}){
    if(p_transition){const r=db[p_transition.table].find(x=>x.id===p_transition.id&&p_transition.de.includes(x.statut));if(!r)throw new Error("transition_refusee");r.statut=p_transition.vers;}
    return p_ops.map(op=>{
      let s=db.stk_soldes.find(x=>x.piece_id===op.piece_id&&x.magasin_id===op.magasin_id);
      if(!s){s={piece_id:op.piece_id,magasin_id:op.magasin_id,emplacement_id:0,qte_physique:0,qte_reservee:0};db.stk_soldes.push(s);}
      const dispo=s.qte_physique-s.qte_reservee;let q=op.quantite;
      const line=op.demande_ligne_id&&db.stk_demande_lignes.find(l=>l.id===op.demande_ligne_id);
      if(op.type==="RESERVATION"){q=Math.min(q,Math.max(dispo,0));s.qte_reservee+=q;if(line){line.qte_reservee+=q;line.magasin_id=op.magasin_id;}}
      else if(op.type==="LIBERATION"){s.qte_reservee-=q;if(line){line.qte_reservee-=q;line.qte_liberee+=q;}}
      else if(op.type==="CONSO_WO"){const r=Math.min(q,line?.qte_reservee||0);if(q-r>dispo)throw new Error("stock_insuffisant:"+op.piece_id+":"+op.magasin_id+":"+dispo);s.qte_physique-=q;s.qte_reservee-=r;if(line){line.qte_reservee-=r;line.qte_sortie+=q;}}
      else if(["SORTIE","CONSO_PM","TRANSFERT_SORTIE"].includes(op.type)){if(q>dispo)throw new Error("stock_insuffisant:"+op.piece_id+":"+op.magasin_id+":"+dispo);s.qte_physique-=q;}
      else if(op.type==="AJUSTEMENT"&&op.sens==="-"){if(q>dispo)throw new Error("stock_insuffisant:"+op.piece_id+":"+op.magasin_id+":"+dispo);s.qte_physique-=q;}
      else s.qte_physique+=q;
      db.stk_mouvements.push({id:db.stk_mouvements.length+1,...op,cree_le:new Date().toISOString()});
      return {statut:"ok",cle:op.cle,type:op.type,piece_id:op.piece_id,magasin_id:op.magasin_id,quantite:q};
    });
  }
  return {db,request,rpcCalls};
}

function harness(seed){
  const routes={get:{},post:{},put:{},delete:{}};
  const app=Object.fromEntries(Object.keys(routes).map(m=>[m,(path,...h)=>{routes[m][path]=h;}]));
  const avant=[];app.use=(prefix,h)=>avant.push([prefix,h]); // contrôles communs (quantités entières)
  const f=fakeDb(seed);
  const units={tech:["U1"],sup:["U1"],mag:["U1"],admin:["U1","U2"]};
  const removed=[];
  const storage={signUpload:async p=>"https://db.test/up/"+p,signDownload:async p=>"https://db.test/signed/"+p,remove:async ps=>{removed.push(...ps);}};
  const stock=registerStockRoutes(app,{requireAuth:(r,s,n)=>n(),supabaseRequest:f.request,supabaseReadAll:(t,q)=>f.request(t,{query:q}),
    permissionAllowed,isAdmin,allowedUnitsForUser:async u=>units[u.id]||[],visibleMachineRows:async()=>[{tag:"M1",designation:"Machine 1",unite:"U1"}],localTimestamp:()=>"2026-12-13 10:00:00",supabaseUrl:"https://db.test",storage});
  async function call(method,path,user,{params={},body={},query={}}={}){
    const url=path.replace(/:(\w+)/g,(_,k)=>params[k]??"");
    const own=routes[method][path];assert.ok(own,"route "+method+" "+path);const handlers=[...avant.filter(([p])=>path.startsWith(p)).map(([p,h])=>(q,r,n)=>h(Object.assign(q,{method:method.toUpperCase(),path:url.slice(p.length)}),r,n)),...own];
    let status=200,payload;
    const res={status(c){status=c;return res;},json(p){payload=p;return res;},send(p){payload=p;return res;},setHeader(){}};
    const req={user,params,body,query};
    let i=0;const next=async()=>{const h=handlers[i++];if(h)await h(req,res,next);};
    await next();return {status,body:payload};
  }
  return {call,f,stock,removed};
}

const seed={
  stk_categories:[],stk_unites_mesure:[],stk_piece_machines:[],stk_audit:[],stk_parametres:[],
  stk_pieces:[{id:1,reference:"BRG-1",designation:"Roulement",criticite:"Haute",stock_min:2,stock_securite:1,point_commande:3,actif:true,unite:"Pièce",categorie_id:null}],
  stk_magasins:[{id:1,code:"MAG-A",nom:"A",statut:"Actif"},{id:2,code:"MAG-B",nom:"B",statut:"Actif"}],
  stk_magasin_unites:[{magasin_id:1,unite:"U1"},{magasin_id:2,unite:"U2"}],
  stk_emplacements:[],stk_soldes:[{piece_id:1,magasin_id:1,emplacement_id:0,qte_physique:5,qte_reservee:0}],
  stk_mouvements:[],stk_demandes:[],stk_demande_lignes:[],stk_transferts:[],stk_transfert_lignes:[],stk_inventaires:[],stk_inventaire_lignes:[],
  pannes:[{id:50,wo:"WO-50",machine:"M1",unite:"U1",statut:"Open"}],machines:[{tag:"M1",designation:"Machine 1",unite:"U1"}]
};
const tech={id:"tech",role:"technicien",fonction:"Technicien",nom:"Tech"},sup={id:"sup",role:"superviseur",fonction:"Superviseur",nom:"Sup"},admin={id:"admin",role:"admin",nom:"Admin"};

// Demande WO « ancien circuit » (créée avant les bons de sortie) : toujours traitée depuis le panneau Pièces du WO.
function legacyDemande(f,qte){
  f.db.stk_demandes.push({id:900,numero:"DEM-OLD",statut:"En attente",panne_id:50,wo:"WO-50",machine_tag:"M1",demandeur_id:"tech",demandeur_nom:"Tech",origine:"WO",priorite:"Normale"});
  f.db.stk_demande_lignes.push({id:901,demande_id:900,piece_id:1,magasin_id:null,qte_demandee:qte,qte_reservee:0,qte_sortie:0,qte_liberee:0});
  return {status:201,body:{id:900}};
}

test("WO, ancien circuit : validation sans réservation, pas de sortie sans bon, clôture", async()=>{
  const {call,f,stock}=harness(seed);
  const created=legacyDemande(f,8);
  assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.id;
  assert.equal((await call("post","/api/stock/demandes/:id/valider",tech,{params:{id}})).status,403,"un technicien ne valide pas");
  const v=await call("post","/api/stock/demandes/:id/valider",sup,{params:{id},body:{}});
  assert.equal(v.status,200,JSON.stringify(v.body));
  const line=f.db.stk_demande_lignes[0];
  assert.equal(line.qte_reservee,0,"rien n'est mis de côté");
  assert.equal(f.db.stk_soldes[0].qte_reservee,0);assert.equal(f.db.stk_soldes[0].qte_physique,5);assert.equal(line.magasin_id,1);
  assert.equal((await call("post","/api/stock/demandes/:id/valider",sup,{params:{id}})).status,409,"pas de double validation");
  assert.equal((await call("post","/api/stock/demandes/:id/sortie",sup,{params:{id},body:{cle:"x",lignes:[{id:line.id,quantite:3}]}})).status,409,"plus de sortie sans bon");
  assert.equal(f.db.stk_soldes[0].qte_physique,5);
  await stock.releaseForPanne(sup,50);
  assert.equal(f.db.stk_soldes[0].qte_reservee,0);
  assert.equal(f.db.stk_demandes[0].statut,"Clôturée");
  assert.equal(f.db.pannes[0].statut,"Open","le WO n'est jamais fermé par le stock");
});

test("Magasins : création libre, unités hors périmètre ignorées, droits", async()=>{
  const {call,f}=harness(seed);
  assert.equal((await call("post","/api/stock/magasins",sup,{body:{code:"x",nom:"X"}})).status,403);
  const r=await call("post","/api/stock/magasins",admin,{body:{code:"mag-c",nom:"C",unites:["U1","U2","ZZ"]}});
  assert.equal(r.status,201,JSON.stringify(r.body));
  assert.equal(r.body.code,"MAG-C");
  assert.deepEqual(f.db.stk_magasin_unites.filter(x=>x.magasin_id===r.body.id).map(x=>x.unite).sort(),["U1","U2"]);
});

test("Mouvements : magasin hors des unités refusé, motif obligatoire pour une sortie", async()=>{
  const {call}=harness(seed);
  assert.equal((await call("post","/api/stock/mouvements",sup,{body:{type:"ENTREE",piece_id:1,magasin_id:2,quantite:1}})).status,403);
  assert.equal((await call("post","/api/stock/mouvements",sup,{body:{type:"SORTIE",piece_id:1,magasin_id:1,quantite:1,motif:"x"}})).status,400,"sortie seulement par une demande");
  assert.equal((await call("post","/api/stock/mouvements",sup,{body:{type:"CONSO_WO",piece_id:1,magasin_id:1,quantite:1}})).status,400,"types internes interdits");
  assert.equal((await call("post","/api/stock/mouvements",sup,{body:{type:"AJUSTEMENT",piece_id:1,magasin_id:1,quantite:1,motif:"x"}})).status,403,"ajustement réservé");
  const ok=await call("post","/api/stock/mouvements",sup,{body:{type:"ENTREE",piece_id:1,magasin_id:1,quantite:4}});
  assert.equal(ok.status,201,JSON.stringify(ok.body));
});

test("Transfert : approbation par le magasin source, expédition puis réception partielle", async()=>{
  const {call,f}=harness(seed);
  const t=await call("post","/api/stock/transferts",admin,{body:{source_magasin_id:1,dest_magasin_id:2,soumettre:true,lignes:[{piece_id:1,quantite:4}]}});
  assert.equal(t.status,201,JSON.stringify(t.body));
  const id=t.body.id;
  assert.equal((await call("post","/api/stock/transferts/:id/approuver",admin,{params:{id}})).status,200);
  const e=await call("post","/api/stock/transferts/:id/expedier",admin,{params:{id},body:{}});
  assert.equal(e.status,200,JSON.stringify(e.body));
  assert.equal(f.db.stk_transferts[0].statut,"En transit");
  const line=f.db.stk_transfert_lignes[0];line.qte_expediee=4; // mis à jour par la fonction SQL réelle
  const r=await call("post","/api/stock/transferts/:id/recevoir",admin,{params:{id},body:{cle:"r1",lignes:[{id:line.id,quantite:3,ecart_motif:"1 cassé"}]}});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.statut,"Partiellement reçu");
  assert.equal(f.db.stk_soldes.find(s=>s.magasin_id===2).qte_physique,3);
});

test("Inventaire : comptage, motif obligatoire pour un écart, validation = ajustement", async()=>{
  const {call,f}=harness(seed);
  const inv=await call("post","/api/stock/inventaires",admin,{body:{magasin_id:1}});
  assert.equal(inv.status,201,JSON.stringify(inv.body));
  const id=inv.body.id,line=f.db.stk_inventaire_lignes[0];
  assert.equal(line.qte_theorique,5);
  const bad=await call("post","/api/stock/inventaires/:id/comptage",admin,{params:{id},body:{soumettre:true,lignes:[{id:line.id,qte_comptee:4}]}});
  assert.equal(bad.status,400);
  const ok=await call("post","/api/stock/inventaires/:id/comptage",admin,{params:{id},body:{soumettre:true,lignes:[{id:line.id,qte_comptee:4,motif:"casse"}]}});
  assert.equal(ok.status,200,JSON.stringify(ok.body));
  const v=await call("post","/api/stock/inventaires/:id/valider",admin,{params:{id}});
  assert.equal(v.status,200,JSON.stringify(v.body));
  const mv=f.db.stk_mouvements.at(-1);
  assert.equal(mv.type,"AJUSTEMENT");assert.equal(mv.sens,"-");assert.equal(mv.quantite,1);
});

test("PM réalisée : les pièces partent en bon de sortie, le stock baisse à la sortie du magasinier", async()=>{
  const {call,f,stock}=harness({...seed,stk_bons:[],stk_bon_lignes:[],pieces_historique:[]});
  const pm={id:7,machine_tag:"M1",unite:"U1",frequence:"Mensuelle",date_prevue:"2026-12-20"};
  assert.deepEqual(await stock.requestForPM(tech,pm,undefined),[]);
  const [b]=await stock.requestForPM(tech,pm,{lignes:[{piece_id:1,quantite:2}],priorite:"Urgente"});
  assert.equal(b.origine,"PM");assert.equal(b.pm_programmee_id,7);assert.equal(b.unite,"U1");assert.equal(b.priorite,"Urgente");assert.match(b.objet,/PM Mensuelle — M1/);
  assert.equal(f.db.stk_soldes[0].qte_physique,5,"rien ne sort avant l'approbation");
  // Ancien écran encore ouvert : liste simple avec magasin.
  assert.equal((await stock.requestForPM(sup,pm,[{piece_id:1,magasin_id:1,quantite:1}])).length,1);
  await call("post","/api/stock/bons/:id/approuver",sup,{params:{id:b.id}});
  await call("post","/api/stock/bons/:id/servir",admin,{params:{id:b.id}});
  const mv=f.db.stk_mouvements.at(-1);
  assert.equal(mv.type,"SORTIE");assert.equal(mv.pm_programmee_id,7);assert.equal(consoOrigine(mv),"PM");
  assert.equal(f.db.stk_soldes[0].qte_physique,3);assert.equal(f.db.pieces_historique[0].source,"PM");
  assert.equal((await call("get","/api/stock/rapports/:type",admin,{params:{type:"pm"},query:{}})).status,200);
});

test("Vue d'ensemble de l'Accueil et rapports à partir des données réelles", async()=>{
  const {call}=harness(seed);
  const o=await call("get","/api/stock/overview",sup);
  assert.equal(o.status,200,JSON.stringify(o.body));
  assert.equal(o.body.kpis.pieces,1);assert.equal(o.body.kpis.quantite,5);assert.equal(o.body.kpis.magasins,1,"seulement les magasins de ses unités");assert.equal((await call("get","/api/stock/overview",admin)).body.kpis.magasins,2);
  for(const type of ["magasin","categorie","equipement","unite","consommation","wo","pm","mouvements","critiques","stock_bas","ecarts"]){
    const r=await call("get","/api/stock/rapports/:type",sup,{params:{type},query:{}});
    assert.equal(r.status,200,type+" "+JSON.stringify(r.body));
    assert.ok(Array.isArray(r.body.lignes),type);
  }
});

test("PM : kit, réservation anticipée, réalisation = libération + bon de sortie", async()=>{
  const d=new Date(Date.now()+3*864e5).toISOString().slice(0,10);
  const {call,f,stock}=harness({...seed,stk_kits_pm:[],pieces_historique:[],stk_bons:[],stk_bon_lignes:[],
    pm_programmees:[{id:7,machine_tag:"M1",machine_designation:"Machine 1",unite:"U1",frequence:"Mensuelle",date_prevue:d,statut:"Planifiée"}]});
  assert.equal((await call("post","/api/stock/kits",tech,{body:{machine_tag:"M1",piece_id:1,quantite:2}})).status,403,"un technicien ne gère pas les kits");
  const k=await call("post","/api/stock/kits",admin,{body:{machine_tag:"M1",piece_id:1,quantite:2}});
  assert.equal(k.status,201,JSON.stringify(k.body));
  const needs=await call("get","/api/stock/pm-besoins",sup);
  assert.equal(needs.status,200,JSON.stringify(needs.body));
  assert.equal(needs.body.besoins[0].statut,"Couverte");
  const r=await call("post","/api/stock/pm/:id/reserver",sup,{params:{id:7},body:{}});
  assert.equal(r.status,201,JSON.stringify(r.body));
  assert.equal(f.db.stk_soldes[0].qte_reservee,2);
  assert.equal((await call("post","/api/stock/pm/:id/reserver",sup,{params:{id:7},body:{}})).status,409,"pas de double réservation");
  const info=await call("get","/api/stock/pm/:id",tech,{params:{id:7}});
  assert.equal(info.body.reservation.statut,"Validée");
  await stock.requestForPM(sup,{id:7,machine_tag:"M1",unite:"U1"},{lignes:[{piece_id:1,quantite:1}]});
  assert.equal(f.db.stk_soldes[0].qte_reservee,0,"la réservation est libérée");
  assert.equal(f.db.stk_soldes[0].qte_physique,5,"le stock ne baisse qu'à la sortie du bon");
  assert.equal(f.db.stk_demandes[0].statut,"Clôturée");assert.equal(f.db.stk_bons.length,1);
  const a=await call("get","/api/stock/analyse",sup);
  assert.equal(a.status,200,JSON.stringify(a.body));
  assert.equal(a.body.pieces[0].reference,"BRG-1");
  const act=await call("get","/api/stock/actions",sup);
  assert.equal(act.status,200,JSON.stringify(act.body));
});

test("WO : panneau stock du WO et historique machine à la sortie du bon", async()=>{
  const {call,f,stock}=harness({...seed,pieces_historique:[],stk_bons:[],stk_bon_lignes:[]});
  await stock.createDemandeForPanne(tech,f.db.pannes[0],{lignes:[{piece_id:1,quantite:1}]});
  const id=f.db.stk_bons[0].id;
  await call("post","/api/stock/bons/:id/approuver",sup,{params:{id}});await call("post","/api/stock/bons/:id/servir",admin,{params:{id}});
  assert.equal(f.db.pieces_historique[0].source,"Panne");assert.equal(f.db.pieces_historique[0].wo,"WO-50");
  const w=await call("get","/api/stock/wo/:id",tech,{params:{id:50}});
  assert.equal(w.status,200,JSON.stringify(w.body));
  assert.equal(w.body.bons.length,1);assert.equal(w.body.mouvements.length,1);
});

test("Saisie panne : toujours un bon, même si un responsable demande une sortie directe", async()=>{
  const {call,f,stock}=harness({...seed,pieces_historique:[],stk_bons:[],stk_bon_lignes:[]});
  for(const [u,mode] of [[tech,"sortie"],[sup,"sortie"],[admin,"sortie"],[sup,"reserver"]]){
    const r=await stock.createDemandeForPanne(u,f.db.pannes[0],{mode,lignes:[{piece_id:1,quantite:2}]});
    assert.equal(r.mode,"demande");assert.equal(r.bons.length,1);
  }
  assert.equal(f.db.stk_soldes[0].qte_physique,5);assert.equal(f.db.stk_mouvements.length,0);
  const retour=await call("post","/api/stock/mouvements",admin,{body:{type:"RETOUR",piece_id:1,magasin_id:1,quantite:1,motif:"x"}});
  assert.equal(retour.status,400,"un retour demande un bon");
});

test("Pièces dédiées : visibilité par unité et magasin, quantité initiale à la création, demande refusée hors périmètre", async()=>{
  const s=JSON.parse(JSON.stringify(seed));
  s.stk_pieces.push({id:2,reference:"U2-ONLY",designation:"Pièce U2",criticite:"Basse",stock_min:0,actif:true,unite:"Pièce",unite_affectee:"U2"},
    {id:3,reference:"MAGB",designation:"Pièce magasin B",criticite:"Basse",stock_min:0,actif:true,unite:"Pièce",magasin_id:2});
  const {call,f}=harness(s);
  const listTech=(await call("get","/api/stock/pieces",tech)).body.map(p=>p.reference);
  assert.deepEqual(listTech.sort(),["BRG-1"],"le technicien U1 ne voit que les pièces communes ou de ses unités");
  assert.equal((await call("get","/api/stock/pieces",admin)).body.length,3,"l'admin voit tout");
  assert.equal((await call("get","/api/stock/pieces/:id",tech,{params:{id:2}})).status,403);
  const dem=await call("post","/api/stock/demandes",tech,{body:{panne_id:50,lignes:[{piece_id:3,quantite:1}]}});
  assert.equal(dem.status,403,"demande d'une pièce dédiée à un autre magasin refusée");
  // Création par un superviseur U1 : unité U1, magasin A, quantité initiale 7.
  const c=await call("post","/api/stock/pieces",sup,{body:{reference:"new-1",designation:"Nouvelle",unites_affectees:["U1"],magasin_id:1,qte_initiale:7,stock_min:2}});
  assert.equal(c.status,201,JSON.stringify(c.body));
  const created=f.db.stk_pieces.find(p=>p.reference==="NEW-1");
  assert.equal(created.unite_affectee,"U1");assert.deepEqual(created.unites_affectees,["U1"]);assert.equal(created.magasin_id,1);
  assert.equal(created.stock_max,undefined,"le stock maximum n'est plus écrit");
  const solde=f.db.stk_soldes.find(x=>x.piece_id===created.id);
  assert.equal(solde.qte_physique,7,"stock initial enregistré dans le magasin");
  assert.equal(f.db.stk_mouvements.at(-1).type,"INITIAL");
  const bad=await call("post","/api/stock/pieces",sup,{body:{reference:"new-2",designation:"X",unites_affectees:["U1","U2"]}});
  assert.equal(bad.status,403,"on ne dédie une pièce qu'à une de ses unités");
  // Plusieurs unités : visible dès qu'une des unités est celle de l'utilisateur.
  const multi=await call("post","/api/stock/pieces",admin,{body:{reference:"multi",designation:"Multi",unites_affectees:["U2","U1"]}});
  assert.equal(multi.status,201);
  assert.ok((await call("get","/api/stock/pieces",tech)).body.some(p=>p.reference==="MULTI"),"pièce U2+U1 visible pour un technicien U1");
  // Un superviseur U1 peut modifier une pièce U2+U1 sans perdre U2.
  const id=f.db.stk_pieces.find(p=>p.reference==="MULTI").id;
  const upd=await call("put","/api/stock/pieces/:id",sup,{params:{id},body:{designation:"Multi 2",unites_affectees:["U2","U1"]}});
  assert.equal(upd.status,200,JSON.stringify(upd.body));
  const noMag=await call("post","/api/stock/pieces",sup,{body:{reference:"new-3",designation:"X",qte_initiale:3}});
  assert.equal(noMag.status,400,"une quantité sans magasin est refusée");
});

test("Plan 2D : emplacements placés, contenu, localisation d'une pièce, catégories", async()=>{
  const s=JSON.parse(JSON.stringify(seed));
  s.stk_emplacements=[{id:5,magasin_id:1,code:"A-01",actif:true,pos_x:0,pos_y:0,largeur:2,hauteur:1,type:"Rayonnage"},{id:6,magasin_id:1,code:"B-01",actif:true}];
  s.stk_soldes[0].emplacement_id=5;
  s.stk_categories=[{id:1,nom:"Mécanique",actif:true},{id:2,nom:"Roulements",parent_id:1,actif:true}];
  s.stk_pieces[0].categorie_id=1;s.stk_pieces[0].sous_categorie="Roulements";
  const {call,f}=harness(s);
  const plan=(await call("get","/api/stock/plan/:id",sup,{params:{id:1}})).body;
  assert.equal(plan.emplacements.length,1);assert.equal(plan.non_places[0].code,"B-01");
  assert.equal(plan.emplacements[0].pieces[0].reference,"BRG-1");
  const loc=(await call("get","/api/stock/localiser",sup,{query:{q:"roul"}})).body;
  assert.equal(loc[0].lieux[0].emplacement,"A-01");
  const mv=await call("put","/api/stock/emplacements/:id",admin,{params:{id:6},body:{pos_x:3,pos_y:2,largeur:2,type:"Armoire"}});
  assert.equal(mv.status,200);assert.equal(f.db.stk_emplacements[1].pos_x,3);assert.equal(f.db.stk_emplacements[1].type,"Armoire");
  assert.equal((await call("put","/api/stock/categories/:id",admin,{params:{id:1},body:{parent_id:2}})).status,400,"pas de cycle");
  const ren=await call("put","/api/stock/categories/:id",admin,{params:{id:2},body:{nom:"Roulements à billes"}});
  assert.equal(ren.status,200);assert.equal(f.db.stk_pieces[0].sous_categorie,"Roulements à billes","les pièces suivent le renommage");
});

test("Emplacements : hauteur réelle et nombre d'étagères enregistrés, valeurs impossibles refusées", async()=>{
  const {call,f}=harness({...seed,stk_emplacements:[{id:5,magasin_id:1,code:"A-01",actif:true,pos_x:0,pos_y:0,largeur:2,hauteur:1}]});
  const path="/api/stock/emplacements/:id",put=body=>call("put",path,admin,{params:{id:5},body}),e=()=>f.db.stk_emplacements[0];
  assert.equal((await put({hauteur_m:"2,4",nb_etageres:"6"})).status,200);
  assert.deepEqual([e().hauteur_m,e().nb_etageres,e().hauteur],[2.4,6,1],"la taille sur le plan ne change pas");
  const plan=(await call("get","/api/stock/plan/:id",admin,{params:{id:1}})).body;
  assert.deepEqual([plan.emplacements[0].hauteur_m,plan.emplacements[0].nb_etageres],[2.4,6]);
  await put({pos_x:3,pos_y:2});assert.equal(e().hauteur_m,2.4,"un déplacement garde les dimensions");
  for(const bad of [{hauteur_m:0},{hauteur_m:"abc"},{hauteur_m:31},{nb_etageres:0},{nb_etageres:2.5},{nb_etageres:51}])assert.equal((await put(bad)).status,400,JSON.stringify(bad));
  assert.deepEqual([e().hauteur_m,e().nb_etageres],[2.4,6]);
  await put({longueur_m:"7",largeur_m:"0,6"});assert.deepEqual([e().longueur_m,e().largeur_m,e().hauteur_m],[7,0.6,2.4]);
  await put({longueur_m:"7",largeur_m:"0,6",orientation:"V",x_m:"8,8",y_m:5.2});
  assert.deepEqual([e().x_m,e().y_m,e().pos_x,e().pos_y,e().largeur,e().hauteur,e().orientation],[8.8,5.2,8,5,1,7,"V"],"anciennes cases tenues à jour");
  await put({pos_x:4,pos_y:1});assert.deepEqual([e().x_m,e().y_m],[4,1],"écran d'une ancienne version");
  assert.equal((await put({x_m:41})).status,400);
  await put({x_m:null,y_m:null});assert.deepEqual([e().x_m,e().pos_x],[null,null],"retiré du plan");
  for(const bad of [{longueur_m:101},{largeur_m:-1}])assert.equal((await put(bad)).status,400,JSON.stringify(bad));
  await put({hauteur_m:"",nb_etageres:null});assert.deepEqual([e().hauteur_m,e().nb_etageres],[null,null]);
});

test("Ranger une pièce : emplacement, étage et travée exacts, sans changer le stock du magasin", async()=>{
  const {call,f}=harness({...seed,stk_rangements:[],stk_emplacements:[{id:5,magasin_id:1,code:"R1",actif:true,x_m:0,y_m:0,pos_x:0,pos_y:0,nb_etageres:6,nb_travees:7},{id:6,magasin_id:1,code:"Z1",actif:true}]});
  const ranger=(body,user=admin)=>call("post","/api/stock/magasins/:id/ranger",user,{params:{id:1},body:{piece_id:1,...body}});
  const total=()=>f.db.stk_soldes.reduce((n,s)=>n+s.qte_physique,0),plan=async()=>(await call("get","/api/stock/plan/:id",admin,{params:{id:1}})).body;
  assert.equal((await ranger({vers:5,niveau:7})).status,400,"6 étagères seulement");
  assert.equal((await ranger({vers:5,travee:8})).status,400);
  assert.equal((await ranger({vers:5,quantite:9})).status,409,"pas plus que le stock");
  assert.equal((await ranger({vers:5,depuis:5,niveau:1})).status,409,"la pièce n'y est pas");
  assert.equal((await ranger({vers:99})).status,404);
  assert.equal((await ranger({vers:5},tech)).status,403);
  const r=await ranger({vers:5,niveau:2,travee:"3",quantite:4});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(total(),5);
  let p=await plan();const x=p.emplacements[0].pieces[0];assert.deepEqual([x.physique,x.niveau,x.travee,p.sans_emplacement[0].physique],[4,2,3,1]);
  assert.equal((await ranger({vers:6,depuis:5})).status,200);
  p=await plan();assert.equal(p.emplacements[0].pieces.length,0);assert.equal(p.non_places[0].pieces[0].physique,4);assert.equal(f.db.stk_rangements.length,0,"l'ancienne position est retirée");
  assert.equal(f.db.stk_mouvements.length,0);
  await call("put","/api/stock/emplacements/:id",admin,{params:{id:6},body:{nb_travees:"3"}});assert.equal(f.db.stk_emplacements[1].nb_travees,3);
});

test("Excel emplacements : dimensions exportées et importées ; un ancien fichier ne les efface pas", async()=>{
  const {call,f}=harness({...seed,stk_emplacements:[{id:5,magasin_id:1,code:"A-01",actif:true,pos_x:3,pos_y:2,x_m:3.5,y_m:2,largeur:1,hauteur:1,hauteur_m:2.4,nb_etageres:6}]});
  const e=()=>f.db.stk_emplacements[0],mag=f.db.stk_magasins.find(m=>m.id===1).code;
  const imp=(cols,row)=>call("post","/api/stock/excel/:key/import",admin,{params:{key:"emplacements"},body:{file:makeXlsx(cols,[row]).toString("base64")}});
  const out=readXlsx(Buffer.from((await call("get","/api/stock/excel/:key",admin,{params:{key:"emplacements"}})).body));
  const at=h=>out[0].indexOf(h);assert.equal(Number(out[1][at("Hauteur réelle (m)")]),2.4);assert.equal(Number(out[1][at("Nombre d'étagères")]),6);
  await imp(["Magasin","Code","Largeur","Hauteur"],[mag,"A-01","2","3"]);
  assert.deepEqual([e().x_m,e().pos_x,e().hauteur_m,e().nb_etageres],[3.5,3,2.4,6],"un ancien fichier ne déplace rien");
  await imp(["Magasin","Code","Position depuis la gauche (m)","Position depuis le haut (m)","Sens de la longueur"],[mag,"A-01","8,8","5","Vertical"]);assert.deepEqual([e().x_m,e().y_m,e().pos_x,e().orientation],[8.8,5,8,"V"]);
  await imp(["Magasin","Code","Hauteur réelle (m)","Nombre d'étagères"],[mag,"A-01","3,1","4"]);
  assert.deepEqual([e().hauteur_m,e().nb_etageres],[3.1,4]);
  await imp(["Magasin","Code","Longueur réelle (m)","Largeur réelle (m)"],[mag,"A-01","7","0,6"]);assert.deepEqual([e().longueur_m,e().largeur_m,e().hauteur_m],[7,0.6,3.1]);
  assert.equal((await imp(["Magasin","Code","Nombre d'étagères"],[mag,"A-01","99"])).body.errors.length,1);assert.equal(e().nb_etageres,4);
});

test("Bon de sortie : demande, approbation hiérarchique sans réservation, sortie par le magasinier", async()=>{
  const {call,f}=harness({...seed,stk_bons:[],stk_bon_lignes:[]});
  const mag={id:"mag",role:"technicien",fonction:"Magasinier",nom:"Mag",permissions:{stock_bons:{view:true,create:true,edit:true}}};
  const c=await call("post","/api/stock/bons",tech,{body:{magasin_id:1,unite:"U1",commentaire:"Usage",objet:"Remplacement roulement",lignes:[{piece_id:1,quantite:2},{piece_id:1,quantite:1}]}});
  assert.equal(c.status,201,JSON.stringify(c.body));
  assert.equal(c.body.statut,"En attente");assert.equal(c.body.unite,"U1");assert.equal(c.body.lignes.length,1);assert.equal(Number(c.body.lignes[0].qte_demandee),3);
  assert.equal(c.body.droits.approuver,false,"le demandeur ne s'approuve pas");
  const id=c.body.id;
  assert.equal((await call("post","/api/stock/bons/:id/approuver",tech,{params:{id}})).status,403);
  assert.equal((await call("post","/api/stock/bons/:id/servir",mag,{params:{id}})).status,403,"pas de sortie avant approbation");
  const a=await call("post","/api/stock/bons/:id/approuver",sup,{params:{id},body:{lignes:[{id:c.body.lignes[0].id,qte_approuvee:2}]}});
  assert.equal(a.status,200,JSON.stringify(a.body));assert.equal(a.body.statut,"Approuvée");
  assert.equal(Number(a.body.lignes[0].qte_reservee),0,"plus de réservation à l'approbation");
  assert.equal(f.db.stk_soldes[0].qte_reservee,0);
  assert.equal((await call("post","/api/stock/bons/:id/servir",sup,{params:{id}})).status,403,"le superviseur n'est pas magasinier");
  const s=await call("post","/api/stock/bons/:id/servir",mag,{params:{id},body:{lignes:[{id:c.body.lignes[0].id,quantite:1}]}});
  assert.equal(s.status,200,JSON.stringify(s.body));assert.equal(s.body.statut,"Servie");
  assert.equal(f.db.stk_soldes[0].qte_physique,4);assert.equal(f.db.stk_soldes[0].qte_reservee,0);
  assert.equal(Number(s.body.lignes[0].qte_servie),1);
});

test("Bon de sortie : retour lié au bon, limité au servi, bon mis à jour", async()=>{
  const {call,f}=harness({...seed,stk_bons:[],stk_bon_lignes:[]});
  const mag={id:"mag",role:"technicien",fonction:"Magasinier",nom:"Mag",permissions:{stock_bons:{view:true,create:true,edit:true},stock_mouvements:{view:true,create:true}}};
  const c=await call("post","/api/stock/bons",tech,{body:{magasin_id:1,commentaire:"Usage",objet:"Roulement",lignes:[{piece_id:1,quantite:3}]}}),id=c.body.id,ligne=c.body.lignes[0].id;
  const retour=(user,q,cle,motif="Non utilisée")=>call("post","/api/stock/bons/:id/retour",user,{params:{id},body:{cle,motif,lignes:[{id:ligne,quantite:q}]}});
  assert.equal((await retour(mag,1,"a")).status,409,"pas de retour avant la sortie");
  await call("post","/api/stock/bons/:id/approuver",sup,{params:{id}});await call("post","/api/stock/bons/:id/servir",mag,{params:{id}});
  const avant=f.db.stk_soldes[0].qte_physique;
  assert.equal((await call("get","/api/stock/bons-retour",mag)).body.length,1);
  assert.equal((await retour(tech,1,"b")).status,403,"droit de mouvement requis");
  assert.equal((await retour(mag,4,"b")).status,400,"pas plus que servi");
  assert.equal((await retour(mag,1.5,"b")).status,400,"nombre entier");
  assert.equal((await retour(mag,1,"b","")).status,400,"motif obligatoire");
  const r=await retour(mag,1,"b");
  assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.retour,"Retour partiel");assert.equal(r.body.lignes[0].qte_retournee,1);
  assert.equal(r.body.retours[0].motif,"Non utilisée");assert.equal(f.db.stk_soldes[0].qte_physique,avant+1);
  await retour(mag,1,"b");assert.equal(f.db.stk_soldes[0].qte_physique,avant+1,"double envoi ignoré");
  assert.equal((await retour(mag,3,"c")).status,400);
  assert.equal((await retour(mag,2,"d")).body.retour,"Retour complet");
  assert.equal((await call("get","/api/stock/bons-retour",mag)).body.length,0);
  assert.equal((await call("get","/api/stock/bons/:id",tech,{params:{id}})).body.lignes[0].qte_retournee,3);
});

test("Quantités : virgule pour un litre, refusée pour une pièce, sur tout le circuit du bon", async()=>{
  const s=structuredClone(seed);s.stk_pieces.push({...s.stk_pieces[0],id:2,reference:"HUILE",unite:"Litre"});
  s.stk_soldes.push({piece_id:2,magasin_id:1,emplacement_id:0,qte_physique:10,qte_reservee:0});
  const {call,f}=harness({...s,stk_bons:[],stk_bon_lignes:[]});
  const bon=(piece_id,quantite)=>call("post","/api/stock/bons",tech,{body:{magasin_id:1,commentaire:"Usage",objet:"Vidange",lignes:[{piece_id,quantite}]}});
  assert.equal((await bon(1,1.5)).status,400);assert.equal((await bon(2,1.255)).status,400);
  const c=await bon(2,2.5);assert.equal(c.status,201,JSON.stringify(c.body));
  const id=c.body.id,ligne=c.body.lignes[0].id;
  assert.equal((await call("post","/api/stock/bons/:id/approuver",sup,{params:{id},body:{lignes:[{id:ligne,qte_approuvee:2.4}]}})).status,200);
  assert.equal((await call("post","/api/stock/bons/:id/servir",admin,{params:{id},body:{lignes:[{id:ligne,quantite:2.3}]}})).status,200);
  for(const [q,cle] of [[0.7,"a"],[1.6,"b"]])assert.equal((await call("post","/api/stock/bons/:id/retour",admin,{params:{id},body:{cle,motif:"Reste",lignes:[{id:ligne,quantite:q}]}})).status,201);
  const fin=(await call("get","/api/stock/bons/:id",admin,{params:{id}})).body;
  assert.equal(fin.retour,"Retour complet");assert.equal(fin.lignes[0].qte_retournee,2.3);
  assert.equal(Math.round(f.db.stk_soldes[1].qte_physique*100)/100,10);
});

test("Bon de sortie : refus avec motif et annulation par le demandeur", async()=>{
  const {call,f}=harness({...seed,stk_bons:[],stk_bon_lignes:[]});
  const c=await call("post","/api/stock/bons",tech,{body:{magasin_id:1,commentaire:"Usage",objet:"Essai",lignes:[{piece_id:1,quantite:1}]}});
  assert.equal((await call("post","/api/stock/bons/:id/refuser",sup,{params:{id:c.body.id},body:{}})).status,400,"motif obligatoire");
  const r=await call("post","/api/stock/bons/:id/refuser",sup,{params:{id:c.body.id},body:{motif:"Pièce déjà en atelier"}});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.statut,"Refusée");
  const d=await call("post","/api/stock/bons",tech,{body:{magasin_id:1,commentaire:"Usage",objet:"Essai 2",lignes:[{piece_id:1,quantite:1}]}});
  assert.equal((await call("post","/api/stock/bons/:id/annuler",sup,{params:{id:d.body.id}})).status,403);
  assert.equal((await call("post","/api/stock/bons/:id/annuler",tech,{params:{id:d.body.id}})).body.statut,"Annulée");
  assert.equal((await call("post","/api/stock/bons",tech,{body:{magasin_id:2,commentaire:"Usage",objet:"Autre unité",lignes:[{piece_id:1,quantite:1}]}})).status,403,"magasin d'une autre unité");
  assert.equal(f.db.stk_soldes[0].qte_reservee,0);
});

test("Demande de pièces : unité facultative, commentaire obligatoire, date de demande", async()=>{
  const {call}=harness({...seed,stk_bons:[],stk_bon_lignes:[]});
  const base={magasin_id:1,objet:"Essai",lignes:[{piece_id:1,quantite:1}]};
  const jour=new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"});
  assert.equal((await call("post","/api/stock/bons",tech,{body:{...base,commentaire:"  "}})).status,400);
  assert.equal((await call("post","/api/stock/bons",tech,{body:{...base,commentaire:"x",date_demande:"2999-01-01"}})).status,400);
  const sans=await call("post","/api/stock/bons",tech,{body:{...base,commentaire:"Usure"}});
  assert.equal(sans.status,201);assert.equal(sans.body.unite,null);assert.equal(sans.body.date_demande,jour);assert.equal(sans.body.commentaire,"Usure");
  assert.equal((await call("post","/api/stock/bons",tech,{body:{...base,commentaire:"x",date_demande:"2026-12-01"}})).body.date_demande,"2026-12-01");
  // Sans unité : le responsable d'une unité du magasin peut toujours approuver.
  assert.equal((await call("post","/api/stock/bons/:id/approuver",sup,{params:{id:sans.body.id}})).status,200);
});

test("bonRights : approbateur = lead de l'unité, magasinier = droit Modifier sur le magasin ou responsable", ()=>{
  const bon={statut:"En attente",unite:"U1",magasin_id:1,demandeur_id:"t"};
  const base={me:"x",admin:false,lead:false,units:new Set(["U1"]),magasinier:false,magasinIds:new Set([1]),responsableDe:new Set()};
  assert.equal(bonRights(bon,{...base,lead:true}).approuver,true);
  assert.equal(bonRights(bon,{...base,lead:true,units:new Set(["U2"])}).approuver,false);
  assert.equal(bonRights(bon,base).approuver,false);
  const ok={...bon,statut:"Approuvée"};
  assert.equal(bonRights(ok,{...base,magasinier:true}).servir,true);
  assert.equal(bonRights(ok,{...base,magasinier:true,magasinIds:new Set([2])}).servir,false);
  assert.equal(bonRights(ok,{...base,responsableDe:new Set([1])}).servir,true);
  // Responsable du magasin : approuve (sauf son propre bon) ; magasinier désigné : sort après approbation seulement.
  assert.equal(bonRights(bon,{...base,units:new Set(),responsableDe:new Set([1])}).approuver,true);
  assert.equal(bonRights({...bon,demandeur_id:"x"},{...base,responsableDe:new Set([1])}).approuver,false);
  assert.equal(bonRights(bon,{...base,magasinierDe:new Set([1])}).servir,false);
  assert.equal(bonRights(bon,{...base,magasinierDe:new Set([1])}).approuver,false);
  assert.equal(bonRights(ok,{...base,magasinIds:new Set(),magasinierDe:new Set([1])}).servir,true);
  assert.equal(bonRights(ok,{...base,magasinierDe:new Set([2])}).servir,false);
});

test("Excel stock : modèle avec instructions, import des pièces et du stock initial, réimport ignoré", async()=>{
  const {call,f}=harness({...seed,stk_pieces:[...seed.stk_pieces],stk_soldes:[...seed.stk_soldes]});
  const t=await call("get","/api/stock/excel/:key",admin,{params:{key:"pieces"},query:{template:"1"}});
  assert.equal(t.status,200);const tm=readXlsx(Buffer.from(t.body));assert.ok(tm[0].some(h=>/R[ée]f[ée]rence/i.test(h)));
  const cols=tm[0];
  const row=cols.map(h=>/^R[ée]f[ée]rence/i.test(h)?"FLT-9":/^D[ée]signation/i.test(h)?"Filtre":/minimum/i.test(h)?"1":"");
  const file=makeXlsx(cols,[row]).toString("base64");
  const i=await call("post","/api/stock/excel/:key/import",admin,{params:{key:"pieces"},body:{file}});
  assert.equal(i.status,200,JSON.stringify(i.body));assert.equal(i.body.crees,1);
  assert.ok(f.db.stk_pieces.some(p=>p.reference==="FLT-9"));
  assert.equal((await call("post","/api/stock/excel/:key/import",tech,{params:{key:"pieces"},body:{file}})).status,403,"technicien sans droit");
  const st=readXlsx(Buffer.from((await call("get","/api/stock/excel/:key",admin,{params:{key:"stock"},query:{template:"1"}})).body))[0];
  const srow=st.map(h=>/^Magasin/i.test(h)?"MAG-A":/^R[ée]f[ée]rence/i.test(h)?"BRG-1":/^Quantit/i.test(h)?"3":/^Type/i.test(h)?"ENTREE":"");
  const sfile=makeXlsx(st,[srow]).toString("base64");
  const s1=await call("post","/api/stock/excel/:key/import",admin,{params:{key:"stock"},body:{file:sfile}});
  assert.equal(s1.status,200,JSON.stringify(s1.body));
  assert.equal(f.db.stk_soldes[0].qte_physique,8);
  const e=await call("get","/api/stock/excel/:key",admin,{params:{key:"mouvements"}});assert.equal(e.status,200);
  assert.equal((await call("post","/api/stock/excel/:key/import",admin,{params:{key:"mouvements"},body:{file:sfile}})).status,404,"export seul");
});

test("Coût de maintenance : prix figé sur le mouvement, sinon prix actuel, sorties sans prix comptées à part", ()=>{
  const now=new Date(2026,11,15),d=(m,day=10)=>new Date(2026,m,day).toISOString();
  const pieces=[{id:1,reference:"A",prix_unitaire:100,actif:true},{id:2,reference:"B",prix_unitaire:null,actif:true},{id:3,reference:"C",prix_unitaire:50,actif:true}];
  const moves=[{type:"CONSO_WO",piece_id:1,quantite:-2,prix_unitaire:80,machine_tag:"M1",cree_le:d(11)},
    {type:"CONSO_PM",piece_id:3,quantite:-1,machine_tag:"M2",cree_le:d(11)},
    {type:"SORTIE",piece_id:2,quantite:-4,cree_le:d(11)},
    {type:"CONSO_WO",piece_id:1,quantite:-1,cree_le:d(10)},
    {type:"ENTREE",piece_id:1,quantite:10,cree_le:d(11)},
    {type:"CONSO_WO",piece_id:1,quantite:-1,cree_le:new Date(2025,11,10).toISOString()}];
  const c=computeCosts(pieces,moves,now);
  assert.equal(c.mois,210);assert.equal(c.precedent,100);assert.equal(c.annee,310);assert.equal(c.evolution,110);
  assert.equal(c.pieces_sans_prix,1);assert.equal(c.quantite_sans_prix,4);
  assert.deepEqual(c.par_machine[0],{machine:"M1",cout:160});
  const dec=c.par_mois.at(-1);assert.equal(dec.WO,160);assert.equal(dec.PM,50);
  assert.equal(c.prix_renseignes,2);
});

test("Fiche pièce : le stock physique se corrige dans le formulaire (ajustement tracé, pas sous le réservé)", async()=>{
  const {call,f}=harness({...seed,stk_pieces:[{...seed.stk_pieces[0],magasin_id:1}],stk_soldes:[{piece_id:1,magasin_id:1,emplacement_id:0,qte_physique:5,qte_reservee:2}]});
  const body={designation:"Roulement",magasin_id:1,unites_affectees:[]};
  assert.equal((await call("put","/api/stock/pieces/:id",sup,{params:{id:1},body:{...body,qte_physique:1}})).status,400,"sous le réservé");
  const r=await call("put","/api/stock/pieces/:id",sup,{params:{id:1},body:{...body,qte_physique:9}});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.quantite_corrigee,true);
  assert.equal(f.db.stk_soldes[0].qte_physique,9);
  const m=f.db.stk_mouvements.at(-1);assert.equal(m.type,"AJUSTEMENT");assert.equal(m.quantite,4);assert.match(m.motif,/5 → 9/);
  await call("put","/api/stock/pieces/:id",sup,{params:{id:1},body:{...body,qte_physique:3}});
  assert.equal(f.db.stk_soldes[0].qte_physique,3);
  assert.equal((await call("put","/api/stock/pieces/:id",tech,{params:{id:1},body:{...body,qte_physique:4}})).status,403,"technicien sans droit");
});

test("Saisie de panne : une simple demande crée un bon dans Demandes de pièces, lié au WO, et notifie le superviseur", async()=>{
  const {call,f,stock}=harness({...seed,stk_bons:[],stk_bon_lignes:[]});
  const r=await stock.createDemandeForPanne(tech,f.db.pannes[0],{mode:"demande",lignes:[{piece_id:1,quantite:2}]});
  assert.equal(r.mode,"demande");assert.equal(r.bons.length,1);assert.match(r.demande.numero,/^BS-/);
  const bon=f.db.stk_bons[0];assert.equal(bon.panne_id,50);assert.equal(bon.wo,"WO-50");assert.equal(bon.origine,"WO");assert.equal(bon.unite,"U1");assert.equal(bon.magasin_id,1);
  assert.equal(f.db.stk_demandes.length,0,"plus de demande WO séparée");
  const n=await stock.notificationsFor(sup);
  assert.ok(n.some(i=>i.cle==="stk-bon-approuver:"+bon.id&&i.type==="stock"&&i.niveau==="action"));
  const mine=await stock.notificationsFor(tech);assert.ok(!mine.some(i=>i.cle.startsWith("stk-bon-approuver")));
  const cpt=await call("get","/api/stock/compteurs",sup);assert.equal(cpt.body.a_traiter,1);
  await call("post","/api/stock/bons/:id/approuver",sup,{params:{id:bon.id}});
  const mag={id:"mag",role:"technicien",nom:"Mag",permissions:{stock_bons:{view:true,create:true,edit:true}}};
  assert.ok((await stock.notificationsFor(mag)).some(i=>i.cle==="stk-bon-servir:"+bon.id));
  assert.ok(!(await stock.notificationsFor(tech)).some(i=>i.cle==="stk-bon-ok:"+bon.id),"plus de notification à l'approbation");
  await call("post","/api/stock/bons/:id/servir",mag,{params:{id:bon.id}});
  assert.ok((await stock.notificationsFor(tech)).some(i=>i.cle==="stk-bon-servie:"+bon.id));
  const out=f.db.stk_mouvements.find(m=>m.type==="SORTIE");assert.equal(out.panne_id,50);assert.equal(out.wo,"WO-50");
});

test("Rôle magasinier : sert les bons, fait les mouvements, ne crée pas de magasin ni ne valide d'ajustement", ()=>{
  const m={id:"m",role:"magasinier",fonction:"Magasinier"};
  assert.equal(permissionAllowed(m,"stock_bons","edit"),true);
  assert.equal(permissionAllowed(m,"stock_mouvements","create"),true);
  assert.equal(permissionAllowed(m,"stock_mouvements","edit"),true);
  assert.equal(permissionAllowed(m,"stock_transferts","edit"),true);
  assert.equal(permissionAllowed(m,"stock_magasins","create"),false);
  assert.equal(permissionAllowed(m,"stock_inventaire","edit"),false);
  assert.equal(permissionAllowed({role:"technicien",fonction:"Magasinier"},"stock_bons","edit"),true,"poste Magasinier");
  assert.equal(permissionAllowed({role:"technicien",fonction:"Technicien"},"stock_bons","edit"),false);
});

test("Prix et coûts : masqués sans le droit, saisie réservée au droit Modifier", async()=>{
  const {call,f}=harness({...seed,stk_pieces:[{...seed.stk_pieces[0],prix_unitaire:1500}]});
  assert.equal(permissionAllowed(sup,"stock_couts","view"),true);assert.equal(permissionAllowed(sup,"stock_couts","edit"),false);
  assert.equal(permissionAllowed(tech,"stock_couts","view"),false);
  assert.equal((await call("get","/api/stock/pieces",tech)).body[0].prix_unitaire,undefined);
  assert.equal((await call("get","/api/stock/pieces",sup)).body[0].prix_unitaire,1500);
  assert.equal((await call("get","/api/stock/pieces/:id",tech,{params:{id:1}})).body.prix_unitaire,undefined);
  assert.equal((await call("get","/api/stock/overview",{...sup,id:"sup2",fonction:"Shift leader"})).body.couts,null);
  assert.ok((await call("get","/api/stock/overview",sup)).body.couts);
  await call("put","/api/stock/pieces/:id",sup,{params:{id:1},body:{designation:"Roulement",prix_unitaire:9}});
  assert.equal(f.db.stk_pieces[0].prix_unitaire,1500,"le superviseur ne modifie pas le prix par défaut");
  await call("put","/api/stock/pieces/:id",admin,{params:{id:1},body:{designation:"Roulement",prix_unitaire:9}});
  assert.equal(f.db.stk_pieces[0].prix_unitaire,9);
});

test("Techniciens : accès Stock limité aux demandes de pièces", async()=>{
  const {call}=harness(seed);
  const p=resolvePermissions(tech,[]);
  assert.equal(stockDemandeSeule(p),true);assert.equal(stockDemandeSeule(resolvePermissions(sup,[])),false);
  assert.equal(p.stock_mouvements.view,false);assert.equal(p.stock_magasins.view,false);assert.equal(p.stock_bons.create,true);
  for(const r of ["/api/stock/overview","/api/stock/analyse","/api/stock/alertes","/api/stock/soldes"])
    assert.equal((await call("get",r,tech)).status,403,r);
  assert.equal((await call("get","/api/stock/mouvements",tech)).status,403);
  assert.equal((await call("get","/api/stock/pieces",tech)).status,200);
  assert.deepEqual((await call("get","/api/stock/pieces/:id",tech,{params:{id:1}})).body.mouvements,[]);
  assert.equal((await call("get","/api/stock/overview",sup)).status,200);
});

test("Stock visible selon les unités des magasins ; l'admin voit tout", async()=>{
  const s=JSON.parse(JSON.stringify(seed));
  s.stk_pieces.push({id:2,reference:"FLT-2",designation:"Filtre",criticite:"Moyenne",stock_min:0,actif:true,unite:"Pièce",categorie_id:null});
  s.stk_soldes.push({piece_id:2,magasin_id:2,emplacement_id:0,qte_physique:7,qte_reservee:0});
  const {call}=harness(s);
  const supPieces=(await call("get","/api/stock/pieces",sup)).body;
  assert.deepEqual(supPieces.map(p=>p.reference),["BRG-1"],"pièce stockée seulement dans MAG-B (U2) masquée");
  assert.equal((await call("get","/api/stock/pieces",admin)).body.length,2);
  const sold=(await call("get","/api/stock/soldes",sup)).body;
  assert.ok(sold.every(r=>r.magasin_id===1));
  assert.equal((await call("get","/api/stock/soldes",admin)).body.length,2);
  assert.equal((await call("get","/api/stock/overview",sup)).body.kpis.quantite,5);
  assert.equal((await call("get","/api/stock/overview",admin)).body.kpis.quantite,12);
});

test("documents d'une pièce : import, ouverture, retrait effacé du stockage",async()=>{
  const {call,f,removed}=harness(seed);
  const admin={id:"admin",role:"admin",nom:"A"};
  const prep=async nom=>(await call("post","/api/stock/documents/preparer",admin,{body:{nom,taille:60000}})).body;
  assert.equal((await call("post","/api/stock/documents/preparer",admin,{body:{nom:"page.html",taille:10}})).status,400);
  assert.equal((await call("post","/api/stock/documents/preparer",admin,{body:{nom:"a.pdf",taille:11*1024*1024}})).status,400);
  const a=await prep("Fiche été.pdf"),b=await prep("plan.pdf");
  assert.equal(a.mime,"application/pdf");assert.match(a.url,/^https:\/\/db\.test\/storage\/v1\/object\/pieces\/[0-9a-f-]{36}\/Fiche_ete\.pdf$/);
  const lien={nom:"Site",url:"https://skf.com/x.pdf"};
  const c=await call("post","/api/stock/pieces",admin,{body:{reference:"DOC-1",designation:"Doc",documents:[{nom:"Fiche",url:a.url,taille:60000},{nom:"Plan",url:b.url,taille:1},lien,{nom:"PC",url:"C:\\x.pdf"}]}});
  assert.equal(c.status,201);
  const piece=()=>f.db.stk_pieces.find(p=>p.reference==="DOC-1"),id=String(c.body.id);
  assert.equal(piece().documents.length,3);
  const open=url=>call("get","/api/stock/pieces/:id/documents/lien",admin,{params:{id},query:{url}});
  assert.match((await open(a.url)).body.url,/^https:\/\/db\.test\/signed\//);
  assert.equal((await open(a.url.replace("Fiche","Autre"))).status,404,"seul un document de la pièce s'ouvre");
  await call("put","/api/stock/pieces/:id",admin,{params:{id},body:{designation:"Doc"}});
  assert.equal(piece().documents.length,3,"documents non envoyés : conservés");assert.equal(removed.length,0);
  await call("post","/api/stock/documents/abandonner",admin,{body:{urls:[a.url]}});
  assert.equal(removed.length,0,"un fichier rattaché n'est jamais effacé");
  await call("put","/api/stock/pieces/:id",admin,{params:{id},body:{designation:"Doc",documents:[{nom:"Plan",url:b.url},lien]}});
  assert.equal(removed.length,1);assert.ok(removed[0].endsWith("Fiche_ete.pdf"));
  f.db.stk_mouvements.push({id:9001,piece_id:Number(id),magasin_id:1,type:"INITIAL",quantite:2});
  const suppression=await call("post","/api/stock/pieces/supprimer",admin,{body:{ids:[Number(id)]}});
  assert.equal(suppression.status??200,200,JSON.stringify(suppression.body));assert.equal(suppression.body.supprimees,1);
  assert.equal(piece(),undefined);assert.equal(f.db.stk_mouvements.some(m=>m.piece_id===Number(id)),false);
  assert.equal(removed.length,2);assert.ok(removed[1].endsWith("plan.pdf"));
});

test("Nouvelle réception : code ERP facultatif, numéro automatique remplaçable", async()=>{
  const {call,f}=harness(structuredClone(seed));
  const add=(body,u=sup)=>call("post","/api/stock/pieces",u,{body:{designation:"Joint",unites_affectees:["U1"],...body}});
  const a=await add({}),b=await add({reference:"  "});
  assert.equal(a.status,201,JSON.stringify(a.body));
  assert.equal(a.body.reference,"PCE-0001");assert.equal(b.body.reference,"PCE-0002");
  assert.equal((await add({reference:"brg-1"})).status,409,"un code saisi reste unique");
  const put=(id,reference)=>call("put","/api/stock/pieces/:id",sup,{params:{id},body:{designation:"Joint",unites_affectees:["U1"],reference}});
  const ref=id=>f.db.stk_pieces.find(p=>p.id===id).reference;
  assert.equal((await put(a.body.id,"BRG-1")).status,409);
  assert.equal((await put(a.body.id,"")).status,200);assert.equal(ref(a.body.id),"PCE-0001","vide : numéro gardé");
  assert.equal((await put(a.body.id,"erp-77")).status,200);assert.equal(ref(a.body.id),"ERP-77");
  await put(a.body.id,"ERP-78");assert.equal(ref(a.body.id),"ERP-77","un vrai code ne change plus");
});

test("Magasinier d'un magasin : gère le stock de ses unités sans les avoir dans sa fiche, et sans les retirer du magasin", async()=>{
  const s=JSON.parse(JSON.stringify(seed)),id="1b11779b-96f0-4543-84c1-000000000001";
  s.stk_magasin_unites.push({magasin_id:2,unite:"U3"});
  s.stk_magasin_personnes=[{magasin_id:2,effectif_id:id,role:"magasinier",nom:"Mag OSD"}];
  s.pannes.push({id:51,wo:"WO-51",machine:"M2",unite:"U2",statut:"Open"});
  const {call,f}=harness(s);
  const user={id,role:"magasinier",fonction:"Technicien",nom:"Mag OSD",
    permissions:{stock:{view:true,create:true,edit:true},stock_magasins:{view:true,create:true,edit:true},stock_mouvements:{view:true,create:true,edit:true}}};
  const ctx=(await call("get","/api/stock/context",user)).body;
  assert.deepEqual(ctx.unites,["U2","U3"]);assert.deepEqual(ctx.mes_magasins,[2]);
  assert.equal((await call("post","/api/stock/pieces",user,{body:{reference:"FLT-9",designation:"Filtre",unites_affectees:["U2"],magasin_id:2}})).status,201);
  assert.equal((await call("post","/api/stock/pieces",user,{body:{reference:"FLT-8",designation:"Filtre",unites_affectees:["U1"],magasin_id:2}})).status,403,"unité d'un autre magasin");
  assert.equal((await call("get","/api/stock/wo/:id",user,{params:{id:51}})).status,403,"les pannes de ces unités restent fermées");
  // Un responsable de U1 qui modifie MAG-B ne retire pas U2 et U3, hors de son périmètre.
  const other={...user,id:"sup"};
  assert.equal((await call("put","/api/stock/magasins/:id",other,{params:{id:2},body:{nom:"B",unites:["U1"]}})).status,200);
  assert.deepEqual(f.db.stk_magasin_unites.filter(x=>x.magasin_id===2).map(x=>x.unite).sort(),["U1","U2","U3"]);
});

test("Rubrique Configuration masquée à une personne : écrans et écritures fermés, le reste du stock continue", async()=>{
  const {call}=harness(seed),base={id:"mag",supabase_id:"mag",role:"magasinier",fonction:"Technicien",nom:"Mag"};
  const all={view:true,create:true,edit:true};
  const rules=hidden=>[{scope:"personne",subject:"mag",rules:{stock:all,stock_magasins:all,...(hidden?{stock_configuration:{view:false}}:{})}}];
  const open={...base,permissions:resolvePermissions(base,rules(false))},closed={...base,permissions:resolvePermissions(base,rules(true))};
  assert.equal((await call("get","/api/stock/context",open)).body.droits.stock_configuration.view,true,"inchangé pour les autres");
  assert.equal((await call("get","/api/stock/context",closed)).body.droits.stock_configuration.view,false);
  assert.equal((await call("post","/api/stock/categories",open,{body:{nom:"Filtres"}})).status,201);
  assert.equal((await call("post","/api/stock/categories",closed,{body:{nom:"Joints"}})).status,403);
  assert.equal((await call("put","/api/stock/magasins/:id",closed,{params:{id:1},body:{nom:"A"}})).status,403);
  assert.equal((await call("post","/api/stock/excel/:key/import",closed,{params:{key:"magasins"},body:{file:"eA=="}})).status,403);
  assert.equal((await call("post","/api/stock/magasins/:id/emplacements",closed,{params:{id:1},body:{code:"A-01"}})).status,201,"le plan reste utilisable");
  assert.equal((await call("get","/api/stock/pieces",closed)).body.length,1);
});

test("Emplacements : le magasinier crée, modifie et supprime dans son magasin seulement", async()=>{
  const {call,f}=harness({...seed,stk_emplacements:[{id:70,magasin_id:2,code:"B-01"}]}),all={view:true,create:true,edit:true};
  const user={id:"mag",role:"magasinier",fonction:"Technicien",nom:"Mag",permissions:{stock:all,stock_magasins:all,stock_configuration:{view:false}}};
  const path="/api/stock/magasins/:id/emplacements",one="/api/stock/emplacements/:id";
  const made=await call("post",path,user,{params:{id:1},body:{code:"a-01"}});
  assert.equal(made.status,201,JSON.stringify(made.body));
  assert.equal((await call("put",one,user,{params:{id:made.body.id},body:{nom:"Étagère 1"}})).status,200);
  assert.equal((await call("put","/api/stock/magasins/:id/plan",user,{params:{id:1},body:{colonnes:10,lignes:6}})).status,200);
  assert.equal((await call("delete",one,user,{params:{id:made.body.id}})).status,200);
  assert.equal((await call("post",path,user,{params:{id:2},body:{code:"X"}})).status,403);
  assert.equal((await call("put",one,user,{params:{id:70},body:{nom:"X"}})).status,403);
  assert.equal((await call("put","/api/stock/magasins/:id/plan",user,{params:{id:2},body:{}})).status,403);
  assert.equal(f.db.stk_emplacements.length,1);
});
