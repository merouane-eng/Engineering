// Skill matrix : machines et compétences par groupe (Stérile, OSD, Électricité, Instrumentation) et par unité.
// Tables additives skm_elements, skm_evaluations, skm_historique. Les éléments ne sont jamais supprimés (désactivation).
import {readXlsx,makeStyledXlsx,cellRef,STYLED_DXF} from "./excel.js";
import {SKILL_GROUPS,SKILL_GROUP_IDS,unitsForGroup,serviceMatchesGroup,LEVELS,ELEMENT_TYPES,DEFAULT_REQUIRED,validLevel,applies,cellStatus,
  evaluationIndex,matrixStats,parseMatrixSheet,levelLabel} from "../client/src/skills/skillModel.js";
import {canonicalLocalisationCode,sortLocalisations,localisationName} from "../client/src/locationModel.js";

const enc=encodeURIComponent;
const txt=(v,max=200)=>String(v??"").trim().slice(0,max);
const isTrue=v=>v===true||String(v).toLowerCase()==="true"||String(v)==="1";
const today=()=>new Date().toISOString().slice(0,10);
const chunks=(list,size=150)=>{const out=[];for(let i=0;i<list.length;i+=size)out.push(list.slice(i,i+size));return out;};
const personName=p=>[p.nom,p.prenom].filter(Boolean).join(" ");
const author=u=>[u?.nom,u?.prenom].filter(Boolean).join(" ")||u?.matricule||"Utilisateur";

export function skillErrorMessage(error){
  const m=String(error?.message||error||"");
  if(/skm_elements_groupe_code_uq|duplicate key/i.test(m))return "Ce code existe déjà dans ce groupe.";
  if(/skm_/.test(m)&&/does not exist|schema cache/i.test(m))return "Tables Skill matrix absentes de la base.";
  return m.length<200&&!/[{}]/.test(m)?m:"Opération Skill matrix impossible.";
}

export function skillRights(user,permissionAllowed){
  const view=permissionAllowed(user,"skills","view");
  // Retirer un élément de la matrice : administrateurs uniquement (demande de Merouane).
  return {view,evaluate:view&&permissionAllowed(user,"skills","create"),configure:view&&permissionAllowed(user,"skills","edit"),supprimer:view&&user?.role==="admin"};
}

// Construction du classeur Excel (feuille Matrice en premier : c'est elle qui est relue à l'import).
export function buildSkillWorkbook({groupLabel,unitLabel,elements,people,evaluations,exportedBy}){
  const index=evaluationIndex(evaluations);
  const stats=matrixStats(elements,people,index);
  const fixed=["Matricule","Nom","Prénom","Fonction","Unités"],F=fixed.length,last=F+elements.length;
  const title="Skill matrix — "+groupLabel+(unitLabel?" · "+unitLabel:"");
  const rows=[];
  rows.push([{v:title,s:"title"}]);
  rows.push([{v:"Exporté le "+new Date().toLocaleString("fr-FR",{timeZone:"Africa/Algiers"})+" par "+exportedBy+" · "+people.length+" personnes · "+elements.length+" éléments · couverture "+(stats.pct??0)+" %",s:"subtitle"}]);
  rows.push([{v:"Niveaux : "+LEVELS.map(l=>l.value+" "+l.label).join(" · ")+"   |   Vert = niveau requis atteint · Orange = 1 niveau en dessous · Rouge = 2 niveaux ou plus en dessous · Gris (—) = non concerné · Vide = non évalué",s:"subtitle"}]);
  rows.push([...fixed.map(()=>({v:"",s:"header"})),...elements.map(e=>({v:e.libelle,s:"headerV"})),{v:"Couverture",s:"headerV"}]);
  rows.push([...fixed.map(v=>({v,s:"header"})),...elements.map(e=>({v:e.code,s:"header"})),{v:"Couverture %",s:"header"}]);
  rows.push([{v:"Type",s:"metaLeft"},...[1,2,3,4].map(()=>({v:"",s:"meta"})),
    ...elements.map(e=>({v:ELEMENT_TYPES[e.type]+(e.unite?" · "+localisationName(e.unite):""),s:"meta"})),{v:"",s:"meta"}]);
  rows.push([{v:"Niveau requis",s:"metaLeft"},...[1,2,3,4].map(()=>({v:"",s:"meta"})),
    ...elements.map(e=>({v:Number(e.niveau_requis??DEFAULT_REQUIRED),s:"meta"})),{v:"",s:"meta"}]);
  const firstData=rows.length;
  for(const p of people){
    const s=stats.byPerson.get(p.id);
    rows.push([{v:p.matricule||"",s:"body"},{v:p.nom||"",s:"bodyBold"},{v:p.prenom||"",s:"body"},{v:p.fonction||"",s:"body"},
      {v:(p.units||[]).map(u=>localisationName(u)).join(", "),s:"body"},
      ...elements.map(e=>{
        const level=index.get(p.id+":"+e.id)?.niveau;
        const st=cellStatus(e,p,level);
        if(st==="na")return {v:"—",s:"na"};
        if(st==="none")return {v:"",s:"empty"};
        return {v:Number(level),s:st};
      }),{v:s?.pct==null?"—":s.pct+" %",s:"pct"}]);
  }
  const lastRow=Math.max(firstData,rows.length-1);
  const dataRange=elements.length&&people.length?cellRef(F,firstData)+":"+cellRef(last-1,lastRow):null;
  const req=row=>"$"+(firstData)+"";// ligne Excel du niveau requis = index firstData-1, numéro firstData
  const tl=cellRef(F,firstData),col=tl.replace(/\d+$/,"");
  const matrice={name:"Matrice",tab:"FF1F3A5F",grid:false,rows,freeze:{row:firstData,col:3},
    cols:[14,20,16,22,22,...elements.map(()=>6.5),12],heights:{0:26,3:150,4:30},
    merges:[ "A1:"+cellRef(Math.max(last,F),0),"A2:"+cellRef(Math.max(last,F),1),"A3:"+cellRef(Math.max(last,F),2)],
    autoFilter:"A"+(firstData-2)+":"+cellRef(last,lastRow).replace(/\d+$/,"")+(lastRow+1),
    validations:dataRange?[{sqref:dataRange,list:"0,1,2,3,4",prompt:"0 Non formé · 1 En formation · 2 Sous supervision · 3 Autonome · 4 Expert"}]:[],
    conditional:dataRange?[{sqref:dataRange,rules:[
      {dxf:STYLED_DXF.ok,formula:"AND(ISNUMBER("+tl+"),"+tl+">="+col+req()+")"},
      {dxf:STYLED_DXF.warn,formula:"AND(ISNUMBER("+tl+"),"+tl+"="+col+req()+"-1)"},
      {dxf:STYLED_DXF.bad,formula:"AND(ISNUMBER("+tl+"),"+tl+"<"+col+req()+"-1)"}]}]:[]};
  const elementSheet={name:"Éléments",tab:"FF0F5F73",freeze:{row:1},cols:[16,13,42,16,18,24,14,8,8,14,13],autoFilter:"A1:K"+(elements.length+1),
    rows:[["Code","Type","Libellé","Machine (TAG)","Unité","Catégorie","Niveau requis","Ordre","Actif","Qualifiés","Couverture %"].map(v=>({v,s:"header"})),
      ...elements.map(e=>{const s=stats.byElement.get(e.id);return [{v:e.code,s:"bodyBold"},{v:ELEMENT_TYPES[e.type],s:"body"},{v:e.libelle,s:"body"},
        {v:e.machine_tag||"",s:"body"},{v:e.unite?localisationName(e.unite):"Tout le groupe",s:"body"},{v:e.categorie||"",s:"body"},
        {v:Number(e.niveau_requis??DEFAULT_REQUIRED),s:"pct"},{v:Number(e.ordre||0),s:"empty"},{v:e.actif===false?"Non":"Oui",s:"empty"},
        {v:(s?.qualified||0)+" / "+(s?.applicable||0),s:s&&s.applicable&&s.qualified<2?"bad":"empty"},{v:s?.pct==null?"—":s.pct+" %",s:"pct"}];})]};
  const synthese={name:"Synthèse",tab:"FF13998D",freeze:{row:1},cols:[14,20,16,22,22,12,12,10,12,13],autoFilter:"A1:J"+(people.length+1),
    rows:[["Matricule","Nom","Prénom","Fonction","Unités","Concernés","Qualifiés","Écarts","Non évalués","Couverture %"].map(v=>({v,s:"header"})),
      ...people.map(p=>{const s=stats.byPerson.get(p.id);return [{v:p.matricule||"",s:"body"},{v:p.nom||"",s:"bodyBold"},{v:p.prenom||"",s:"body"},
        {v:p.fonction||"",s:"body"},{v:(p.units||[]).map(u=>localisationName(u)).join(", "),s:"body"},{v:s.applicable,s:"empty"},{v:s.qualified,s:"ok"},
        {v:s.gaps,s:s.gaps?"bad":"empty"},{v:s.applicable-s.evaluated,s:s.applicable-s.evaluated?"warn":"empty"},{v:s.pct==null?"—":s.pct+" %",s:"pct"}];})]};
  const instructions={name:"Instructions",tab:"FF94A3B8",grid:false,cols:[28,100],
    rows:[[{v:"Mode d'emploi de la Skill matrix",s:"title"}],[],
      ...[["Feuille à importer","Seule la première feuille « Matrice » est relue. Ne changez pas son nom de place : laissez-la en premier."],
        ["Personnes","Colonne A = matricule (clé). Si le matricule est vide, le Nom + Prénom doit correspondre exactement à l'Effectif. Les personnes sont celles affectées aux unités du groupe."],
        ["Éléments","Ligne 5 = codes des machines / compétences (clé). Les éléments se créent dans l'application (onglet Configuration), pas dans Excel. Une colonne au code inconnu est ignorée."],
        ["Niveaux","Saisissez 0, 1, 2, 3 ou 4 (liste déroulante). Une case vide ne change rien. « — » = élément d'une autre unité, non concerné."],
        ...LEVELS.map(l=>["Niveau "+l.value+" — "+l.label,l.desc]),
        ["Couleurs","Vert = niveau requis atteint, orange = 1 niveau en dessous, rouge = 2 niveaux ou plus en dessous. Les couleurs se mettent à jour pendant la saisie."],
        ["Import","Dans l'application : Skill matrix > Importer Excel. Un aperçu des changements s'affiche avant l'enregistrement. Chaque changement est tracé dans l'historique."],
        ["Colonnes calculées","« Couverture % » et les feuilles Éléments / Synthèse sont recalculées par l'application ; elles ne sont pas relues."]]
        .map(([a,b])=>[{v:a,s:"bodyBold"},{v:b,s:"body"}])]};
  return makeStyledXlsx([matrice,elementSheet,synthese,instructions]);
}

export function registerSkillRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,permissionAllowed,isAdmin,sameDepartment,allowedUnitsForUser}){
  const rights=user=>skillRights(user,permissionAllowed);
  const need=action=>(req,res,next)=>{
    const r=rights(req.user);
    return r[action]?next():res.status(403).json({error:"Action non autorisée pour la Skill matrix."});
  };
  const fail=(res,error,status=400)=>res.status(status).json({error:skillErrorMessage(error)});

  async function groupUnits(user){
    const units=sortLocalisations((await allowedUnitsForUser(user)).map(canonicalLocalisationCode));
    return new Map(SKILL_GROUP_IDS.map(id=>[id,unitsForGroup(id,units)]));
  }

  async function loadGroup(user,groupe,{withInactive=false}={}){
    if(!SKILL_GROUP_IDS.includes(groupe))throw Object.assign(new Error("Groupe inconnu."),{status:400});
    const units=(await groupUnits(user)).get(groupe)||[];
    if(!units.length&&!isAdmin(user))throw Object.assign(new Error("Aucune unité de ce groupe ne vous est affectée."),{status:403});
    const unitSet=new Set(units);
    const [elementsRaw,employees,links]=await Promise.all([
      supabaseRequest("skm_elements",{query:"?select=*&groupe=eq."+enc(groupe)+"&order=ordre.asc,id.asc"}),
      supabaseRequest("effectif",{query:"?select=id,matricule,nom,prenom,fonction,service,actif,date_depart,masquer_effectif&order=nom.asc,prenom.asc"}),
      supabaseRequest("effectif_unites",{query:"?select=effectif_id,unite"})
    ]);
    const elements=elementsRaw.filter(e=>(withInactive||e.actif!==false)&&(!e.unite||unitSet.has(e.unite)||isAdmin(user)));
    const unitsBy=new Map();
    for(const l of links){
      const u=canonicalLocalisationCode(l.unite);
      if(!unitSet.has(u))continue;
      const k=String(l.effectif_id);
      if(!unitsBy.has(k))unitsBy.set(k,[]);
      if(!unitsBy.get(k).includes(u))unitsBy.get(k).push(u);
    }
    const linkedIds=new Set(links.map(l=>String(l.effectif_id)));
    const now=today();
    const candidates=employees.filter(p=>{
      if(!isTrue(p.actif)||p.masquer_effectif===true)return false;
      const dep=String(p.date_depart||"").slice(0,10);
      if(/^\d{4}-\d{2}-\d{2}$/.test(dep)&&dep<=now)return false;
      // Électricité / Instrumentation interviennent partout : une personne du métier sans unité est rattachée à tout le groupe.
      if(!unitsBy.has(String(p.id))&&["electricite","instrumentation"].includes(groupe)&&serviceMatchesGroup(groupe,p.service)
        &&!linkedIds.has(String(p.id)))unitsBy.set(String(p.id),[...units]);
      if(!unitsBy.has(String(p.id)))return false;
      // Seul le métier du groupe est concerné (ex. Stérile = Maintenance, sans électriciens ni instrumentistes).
      if(!serviceMatchesGroup(groupe,p.service))return false;
      // Les apprentis ne sont pas évalués dans la Skill matrix (demande de Merouane, 14 déc).
      if(/apprenti/i.test(String(p.fonction||"").normalize("NFD")))return false;
      return isAdmin(user)||sameDepartment(user,p.service);
    }).map(p=>({id:p.id,matricule:p.matricule||"",nom:p.nom||"",prenom:p.prenom||"",fonction:p.fonction||"",service:p.service||"",
      units:sortLocalisations(unitsBy.get(String(p.id)))}));
    // Personnes retirées de la matrice par un admin (table skm_exclusions ; absente = aucune exclusion).
    let exclusions=[];
    try{exclusions=await supabaseRequest("skm_exclusions",{query:"?select=*&groupe=eq."+enc(groupe)});}catch{exclusions=[];}
    const excluded=new Map(exclusions.map(x=>[String(x.effectif_id),x]));
    const people=candidates.filter(p=>!excluded.has(String(p.id)));
    const exclus=candidates.filter(p=>excluded.has(String(p.id))).map(p=>({...p,exclu_par:excluded.get(String(p.id)).exclu_par,exclu_le:excluded.get(String(p.id)).created_at}));
    const ids=elements.map(e=>e.id),personIds=new Set(people.map(p=>String(p.id)));
    const evaluations=[];
    for(const part of chunks(ids))
      evaluations.push(...await supabaseRequest("skm_evaluations",{query:"?select=*&element_id=in.("+part.join(",")+")"}));
    return {groupe,units,elements,people,exclus,evaluations:evaluations.filter(ev=>personIds.has(String(ev.effectif_id)))};
  }

  const filterUnit=(data,unite)=>{
    if(!unite)return data;
    const u=canonicalLocalisationCode(unite);
    if(!data.units.includes(u))throw Object.assign(new Error("Unité hors de ce groupe."),{status:400});
    return {...data,elements:data.elements.filter(e=>!e.unite||e.unite===u),people:data.people.filter(p=>p.units.includes(u))};
  };

  app.get("/api/skills/context",requireAuth,need("view"),async(req,res)=>{
    try{
      const map=await groupUnits(req.user);
      const groups=SKILL_GROUPS.map(g=>({...g,units:map.get(g.id)||[]})).filter(g=>g.units.length||isAdmin(req.user));
      res.json({groups,droits:rights(req.user),niveaux:LEVELS});
    }catch(e){fail(res,e,500);}
  });

  app.get("/api/skills/matrix",requireAuth,need("view"),async(req,res)=>{
    try{
      const r=rights(req.user);
      const data=await loadGroup(req.user,String(req.query.groupe||""),{withInactive:r.configure});
      let machines=[];
      if(r.configure){
        const unitSet=new Set(data.units);
        machines=(await supabaseReadAll("machines","?select=id,tag,designation,unite,actif&order=id.asc"))
          .filter(m=>unitSet.has(canonicalLocalisationCode(m.unite))&&m.actif!==false&&m.actif!==0)
          .map(m=>({tag:m.tag,designation:m.designation||"",unite:canonicalLocalisationCode(m.unite)}))
          .sort((a,b)=>a.unite.localeCompare(b.unite)||a.tag.localeCompare(b.tag));
      }
      res.json({...data,machines});
    }catch(e){fail(res,e,e.status||500);}
  });

  function elementPayload(body,{groupe,units,machines},partial=false){
    const out={};
    const has=k=>Object.prototype.hasOwnProperty.call(body,k);
    if(!partial||has("type")){
      if(!["machine","competence"].includes(body.type))throw new Error("Type invalide : Machine ou Compétence.");
      out.type=body.type;
    }
    if(!partial||has("libelle")){out.libelle=txt(body.libelle,160);if(!out.libelle)throw new Error("Le libellé est obligatoire.");}
    if(!partial||has("code")){
      out.code=txt(body.code,40).toUpperCase().replace(/\s+/g,"-");
      if(!out.code)throw new Error("Le code est obligatoire.");
    }
    if(!partial||has("unite")){
      const u=body.unite?canonicalLocalisationCode(body.unite):null;
      if(u&&!units.includes(u))throw new Error("Unité hors du groupe.");
      out.unite=u;
    }
    if(!partial||has("machine_tag")){
      const tag=txt(body.machine_tag,60)||null;
      if((out.type||body.type)==="machine"){
        const m=machines.find(x=>x.tag===tag);
        if(!m)throw new Error("Machine introuvable dans ce groupe.");
        out.machine_tag=m.tag;
        if(!out.unite)out.unite=m.unite;
      }else out.machine_tag=null;
    }
    if(!partial||has("categorie"))out.categorie=txt(body.categorie,60)||null;
    if(!partial||has("niveau_requis")){
      const n=validLevel(body.niveau_requis??DEFAULT_REQUIRED);
      if(n===undefined||n===null)throw new Error("Niveau requis : 0 à 4.");
      out.niveau_requis=n;
    }
    if(has("ordre"))out.ordre=Math.max(0,Math.min(100000,Number(body.ordre)||0));
    if(has("actif"))out.actif=body.actif!==false;
    return out;
  }

  async function configContext(user,groupe){
    if(!SKILL_GROUP_IDS.includes(groupe))throw new Error("Groupe inconnu.");
    const units=(await groupUnits(user)).get(groupe)||[];
    const unitSet=new Set(units);
    const machines=(await supabaseReadAll("machines","?select=id,tag,designation,unite&order=id.asc"))
      .filter(m=>unitSet.has(canonicalLocalisationCode(m.unite))).map(m=>({tag:m.tag,unite:canonicalLocalisationCode(m.unite)}));
    const existing=await supabaseRequest("skm_elements",{query:"?select=id,code,ordre,groupe&groupe=eq."+enc(groupe)});
    return {groupe,units,machines,existing};
  }

  app.post("/api/skills/elements",requireAuth,need("configure"),async(req,res)=>{
    try{
      const groupe=String(req.body?.groupe||"");
      const ctx=await configContext(req.user,groupe);
      const items=Array.isArray(req.body?.items)?req.body.items:[req.body];
      if(!items.length||items.length>300)throw new Error("Entre 1 et 300 éléments à la fois.");
      const codes=new Set(ctx.existing.map(e=>e.code.toLowerCase()));
      let ordre=Math.max(0,...ctx.existing.map(e=>Number(e.ordre)||0));
      const rows=items.map(item=>{
        const p=elementPayload(item,ctx);
        if(codes.has(p.code.toLowerCase()))throw new Error("Le code "+p.code+" existe déjà dans ce groupe.");
        codes.add(p.code.toLowerCase());
        return {...p,groupe,ordre:(ordre+=10),actif:true,cree_par:author(req.user)};
      });
      const created=await supabaseRequest("skm_elements",{method:"POST",prefer:"return=representation",body:rows});
      res.status(201).json(created);
    }catch(e){fail(res,e);}
  });

  app.patch("/api/skills/elements/:id",requireAuth,need("configure"),async(req,res)=>{
    try{
      const id=Number(req.params.id);
      const [current]=await supabaseRequest("skm_elements",{query:"?select=*&id=eq."+id+"&limit=1"});
      if(!current)return res.status(404).json({error:"Élément introuvable."});
      const ctx=await configContext(req.user,current.groupe);
      if(current.unite&&!ctx.units.includes(current.unite))return res.status(403).json({error:"Élément hors de vos unités."});
      const body={...req.body};
      if(body.type&&body.type!==current.type)throw new Error("Le type d'un élément ne peut pas changer : créez-en un nouveau.");
      delete body.type;
      if(current.type==="machine"&&Object.prototype.hasOwnProperty.call(body,"machine_tag")&&!body.machine_tag)delete body.machine_tag;
      const patch=elementPayload({...body,type:current.type},ctx,true);
      delete patch.type;
      if(patch.code&&ctx.existing.some(e=>e.id!==id&&e.code.toLowerCase()===patch.code.toLowerCase()))
        throw new Error("Le code "+patch.code+" existe déjà dans ce groupe.");
      const [row]=await supabaseRequest("skm_elements",{method:"PATCH",query:"?id=eq."+id,prefer:"return=representation",
        body:{...patch,updated_at:new Date().toISOString()}});
      res.json(row);
    }catch(e){fail(res,e);}
  });

  app.delete("/api/skills/elements/:id",requireAuth,need("supprimer"),async(req,res)=>{
    try{
      const id=Number(req.params.id);
      const [current]=await supabaseRequest("skm_elements",{query:"?select=*&id=eq."+id+"&limit=1"});
      if(!current)return res.status(404).json({error:"Élément introuvable."});
      const ctx=await configContext(req.user,current.groupe);
      if(current.unite&&!ctx.units.includes(current.unite))return res.status(403).json({error:"Élément hors de vos unités."});
      const evals=await supabaseRequest("skm_evaluations",{query:"?select=effectif_id,niveau&element_id=eq."+id});
      if(evals.length)await supabaseRequest("skm_historique",{method:"POST",prefer:"return=minimal",body:evals.map(e=>({effectif_id:e.effectif_id,
        element_id:id,ancien_niveau:e.niveau,nouveau_niveau:null,source:"suppression",auteur:author(req.user),commentaire:"Élément "+current.code+" supprimé"}))});
      await supabaseRequest("skm_evaluations",{method:"DELETE",query:"?element_id=eq."+id});
      await supabaseRequest("skm_elements",{method:"DELETE",query:"?id=eq."+id});
      res.json({ok:true,evaluations_supprimees:evals.length});
    }catch(e){fail(res,e);}
  });

  // Retirer / réintégrer une personne : administrateurs uniquement. Les niveaux sont conservés pour une réintégration.
  app.post("/api/skills/exclusions",requireAuth,need("supprimer"),async(req,res)=>{
    try{
      const groupe=String(req.body?.groupe||"");
      const data=await loadGroup(req.user,groupe);
      const person=data.people.find(p=>String(p.id)===String(req.body?.effectif_id));
      if(!person)return res.status(404).json({error:"Personne hors de ce groupe."});
      await supabaseRequest("skm_exclusions",{method:"POST",query:"?on_conflict=groupe,effectif_id",prefer:"resolution=merge-duplicates,return=minimal",
        body:[{groupe,effectif_id:person.id,exclu_par:author(req.user)}]});
      res.json({ok:true});
    }catch(e){fail(res,e,e.status||400);}
  });
  app.delete("/api/skills/exclusions",requireAuth,need("supprimer"),async(req,res)=>{
    try{
      const groupe=String(req.query?.groupe||"");
      if(!SKILL_GROUP_IDS.includes(groupe))throw new Error("Groupe inconnu.");
      await supabaseRequest("skm_exclusions",{method:"DELETE",query:"?groupe=eq."+enc(groupe)+"&effectif_id=eq."+enc(String(req.query?.effectif_id||""))});
      res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  app.post("/api/skills/elements/ordre",requireAuth,need("configure"),async(req,res)=>{
    try{
      const groupe=String(req.body?.groupe||"");
      const ctx=await configContext(req.user,groupe);
      const known=new Set(ctx.existing.map(e=>e.id));
      const list=(req.body?.ids||[]).map(Number).filter(id=>known.has(id));
      await Promise.all(list.map((id,i)=>supabaseRequest("skm_elements",{method:"PATCH",query:"?id=eq."+id,body:{ordre:(i+1)*10}})));
      res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  async function saveLevels(user,data,changes,source,commentaire){
    const index=evaluationIndex(data.evaluations);
    const real=changes.filter(c=>{
      const cur=index.get(c.effectif_id+":"+c.element_id);
      return (cur?.niveau??null)!==c.niveau||(commentaire!==undefined&&source==="ecran");
    });
    const by=author(user),now=new Date().toISOString();
    const upserts=real.filter(c=>c.niveau!==null).map(c=>({effectif_id:c.effectif_id,element_id:c.element_id,niveau:c.niveau,
      evalue_par:by,date_evaluation:now,commentaire:commentaire!==undefined?(txt(commentaire,300)||null):(index.get(c.effectif_id+":"+c.element_id)?.commentaire??null)}));
    for(const part of chunks(upserts,200))
      await supabaseRequest("skm_evaluations",{method:"POST",query:"?on_conflict=effectif_id,element_id",prefer:"resolution=merge-duplicates,return=minimal",body:part});
    for(const c of real.filter(c=>c.niveau===null))
      await supabaseRequest("skm_evaluations",{method:"DELETE",query:"?effectif_id=eq."+enc(c.effectif_id)+"&element_id=eq."+Number(c.element_id)});
    const history=real.filter(c=>(index.get(c.effectif_id+":"+c.element_id)?.niveau??null)!==c.niveau).map(c=>({effectif_id:c.effectif_id,element_id:c.element_id,
      ancien_niveau:index.get(c.effectif_id+":"+c.element_id)?.niveau??null,nouveau_niveau:c.niveau,source,auteur:by,
      commentaire:commentaire!==undefined?(txt(commentaire,300)||null):null}));
    for(const part of chunks(history,200))
      await supabaseRequest("skm_historique",{method:"POST",prefer:"return=minimal",body:part});
    return {modifies:real.length,historique:history.length};
  }

  app.put("/api/skills/evaluation",requireAuth,need("evaluate"),async(req,res)=>{
    try{
      const {effectif_id,element_id,groupe}=req.body||{};
      const data=await loadGroup(req.user,String(groupe||""));
      const person=data.people.find(p=>String(p.id)===String(effectif_id));
      const element=data.elements.find(e=>Number(e.id)===Number(element_id));
      if(!person||!element)return res.status(404).json({error:"Personne ou élément hors de ce groupe."});
      if(!applies(element,person))throw new Error(personName(person)+" n'est pas affecté(e) à l'unité de cet élément.");
      const niveau=validLevel(req.body.niveau);
      if(niveau===undefined)throw new Error("Niveau invalide : 0 à 4.");
      const result=await saveLevels(req.user,data,[{effectif_id:person.id,element_id:element.id,niveau}],"ecran",req.body.commentaire??undefined);
      res.json({ok:true,...result,evaluation:niveau===null?null:{effectif_id:person.id,element_id:element.id,niveau,
        evalue_par:author(req.user),date_evaluation:new Date().toISOString(),commentaire:txt(req.body.commentaire,300)||null}});
    }catch(e){fail(res,e,e.status||400);}
  });

  app.get("/api/skills/historique",requireAuth,need("view"),async(req,res)=>{
    try{
      const data=await loadGroup(req.user,String(req.query.groupe||""),{withInactive:true});
      const person=req.query.effectif_id?data.people.find(p=>String(p.id)===String(req.query.effectif_id)):null;
      if(req.query.effectif_id&&!person)return res.status(404).json({error:"Personne hors de ce groupe."});
      const elementIds=req.query.element_id?[Number(req.query.element_id)]:data.elements.map(e=>e.id);
      if(!elementIds.length)return res.json([]);
      let query="?select=*&order=created_at.desc&limit=200&element_id=in.("+elementIds.slice(0,300).join(",")+")";
      if(person)query+="&effectif_id=eq."+enc(person.id);
      const rows=await supabaseRequest("skm_historique",{query});
      const visible=new Set(data.people.map(p=>String(p.id)));
      res.json(rows.filter(r=>visible.has(String(r.effectif_id))));
    }catch(e){fail(res,e,e.status||500);}
  });

  app.get("/api/skills/export",requireAuth,need("view"),async(req,res)=>{
    try{
      const groupe=String(req.query.groupe||"");
      const data=filterUnit(await loadGroup(req.user,groupe),req.query.unite);
      const group=SKILL_GROUPS.find(g=>g.id===groupe);
      const unitLabel=req.query.unite?localisationName(canonicalLocalisationCode(req.query.unite)):"";
      const buffer=buildSkillWorkbook({groupLabel:group.label,unitLabel,elements:data.elements,people:data.people,evaluations:data.evaluations,exportedBy:author(req.user)});
      const file=("Skill_matrix_"+group.label+(unitLabel?"_"+unitLabel:"")+"_"+today()).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^A-Za-z0-9_-]+/g,"_");
      res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition",`attachment; filename="${file}.xlsx"`);
      res.send(buffer);
    }catch(e){fail(res,e,e.status||500);}
  });

  app.post("/api/skills/import",requireAuth,need("evaluate"),async(req,res)=>{
    try{
      const groupe=String(req.body?.groupe||"");
      if(typeof req.body?.file!=="string"||!req.body.file)throw new Error("Fichier Excel manquant.");
      const buffer=Buffer.from(req.body.file,"base64");
      const rows=readXlsx(buffer);
      const data=await loadGroup(req.user,groupe);
      const parsed=parseMatrixSheet(rows,data.elements,data.people);
      if(!parsed.columns)throw new Error("Aucun code d'élément de ce groupe n'a été trouvé dans la ligne « Matricule ».");
      const index=evaluationIndex(data.evaluations);
      const pName=new Map(data.people.map(p=>[String(p.id),personName(p)])),eCode=new Map(data.elements.map(e=>[e.id,e.code]));
      const diff=parsed.changes.filter(c=>(index.get(c.effectif_id+":"+c.element_id)?.niveau??null)!==c.niveau)
        .map(c=>({...c,personne:pName.get(String(c.effectif_id)),code:eCode.get(c.element_id),ancien:index.get(c.effectif_id+":"+c.element_id)?.niveau??null}));
      if(diff.length>5000)throw new Error("Plus de 5 000 changements : importez par unité.");
      const summary={changements:diff.length,identiques:parsed.changes.length-diff.length,erreurs:parsed.errors.slice(0,50),
        nb_erreurs:parsed.errors.length,codes_inconnus:parsed.unknownCodes,apercu:diff.slice(0,40)};
      if(req.body.apply!==true)return res.json({...summary,applique:false});
      if(parsed.errors.length&&req.body.ignorer_erreurs!==true)throw new Error("Corrigez les erreurs du fichier ou confirmez l'import des lignes valides.");
      const result=await saveLevels(req.user,data,diff,"excel");
      res.json({...summary,applique:true,...result});
    }catch(e){fail(res,e,e.status||400);}
  });
}

export {levelLabel};
