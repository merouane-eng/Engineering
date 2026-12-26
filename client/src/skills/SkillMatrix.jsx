// Module Skill matrix : machines et compétences par groupe et par unité, niveaux 0 à 4, export / import Excel.
import ModuleHead, { HeadRing } from "../layout/ModuleHead.jsx";
import { Paged } from "../table/Pager.jsx";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {GraduationCap,Grid3x3,UserRound,Settings2,Search,Download,Upload,Cog,Sparkles,TriangleAlert,X,History,Check,Trash2,FileSpreadsheet,Users,Target,Award} from "lucide-react";
import "./skills.css";
import {LEVELS,ELEMENT_TYPES,DEFAULT_REQUIRED,cellStatus,applies,evaluationIndex,matrixStats,levelLabel,normKey} from "./skillModel.js";
import {localisationName} from "../locationModel.js";
const unitName=u=>localisationName(u,{withSite:/__S0/.test(u)});
import SkillConfig from "./SkillConfig.jsx";

const STATUS_LABEL={ok:"Niveau requis atteint",warn:"1 niveau en dessous",bad:"2 niveaux ou plus en dessous",none:"Non évalué",na:"Non concerné"};
const fullName=p=>[p.nom,p.prenom].filter(Boolean).join(" ");
const initials=p=>((p.prenom||"")[0]||"")+((p.nom||"")[0]||"");
const when=v=>v?new Date(v).toLocaleDateString(localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR"):"—";
const toBase64=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]||"");r.onerror=()=>reject(new Error("Lecture du fichier impossible."));r.readAsDataURL(file);});

async function download(path,filename){
  const token=localStorage.getItem("engineering_token");
  const response=await fetch(path,{headers:token?{Authorization:"Bearer "+token}:{}});
  if(!response.ok){const b=await response.json().catch(()=>({}));throw new Error(b.error||"Téléchargement impossible");}
  const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
  const cd=response.headers.get("Content-Disposition")||"";
  a.href=url;a.download=cd.match(/filename="([^"]+)"/)?.[1]||filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}

// Pastille « Harvey ball » : un quart par niveau, couleur selon l'écart au niveau requis.
export function Ball({level,status="ok",size=22}){
  const r=size/2-2,c=size/2;
  if(status==="na")return <span className="skm-na" aria-hidden="true">·</span>;
  if(level===null||level===undefined)return <svg className="skm-ball none" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle cx={c} cy={c} r={r}/></svg>;
  const n=Number(level),angle=n/4*2*Math.PI,x=c+r*Math.sin(angle),y=c-r*Math.cos(angle);
  return <svg className={"skm-ball "+status} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle cx={c} cy={c} r={r} className="rim"/>
    {n===4?<circle cx={c} cy={c} r={r} className="fill"/>:n>0&&<path className="fill" d={`M${c},${c} L${c},${c-r} A${r},${r} 0 ${n>2?1:0},1 ${x},${y} Z`}/>}
  </svg>;
}

function Ring({value,size=64,stroke=7,tone}){
  const r=(size-stroke)/2,len=2*Math.PI*r,v=value==null?0:Math.max(0,Math.min(100,value));
  const t=tone||(value==null?"muted":v>=80?"ok":v>=50?"warn":"bad");
  return <svg className={"skm-ring "+t} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle cx={size/2} cy={size/2} r={r} strokeWidth={stroke} className="track"/>
    <circle cx={size/2} cy={size/2} r={r} strokeWidth={stroke} className="bar" strokeDasharray={len} strokeDashoffset={len*(1-v/100)} transform={`rotate(-90 ${size/2} ${size/2})`}/>
    <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">{value==null?"—":v+"%"}</text>
  </svg>;
}

const Bar=({value})=><span className="skm-bar"><i style={{width:(value||0)+"%"}} className={value==null?"":value>=80?"ok":value>=50?"warn":"bad"}/></span>;

export default function SkillMatrix({api,user}){
  const [ctx,setCtx]=useState(null),[error,setError]=useState("");
  const [groupe,setGroupe]=useState(()=>localStorage.getItem("skm_groupe")||"");
  const [unite,setUnite]=useState("");
  const [data,setData]=useState(null),[loading,setLoading]=useState(false);
  const [tab,setTab]=useState("matrice");
  const [query,setQuery]=useState(""),[type,setType]=useState(""),[onlyGaps,setOnlyGaps]=useState(false);
  const [view,setView]=useState(()=>window.matchMedia?.("(max-width: 720px)").matches?"cartes":"matrice");
  const [cell,setCell]=useState(null),[person,setPerson]=useState(null),[element,setElement]=useState(null),[importing,setImporting]=useState(false);
  const [toast,setToast]=useState(""),[showExclus,setShowExclus]=useState(false);

  useEffect(()=>{api("/api/skills/context").then(c=>{setCtx(c);
    setGroupe(g=>c.groups.some(x=>x.id===g)?g:(c.groups.find(x=>x.units.length)||c.groups[0])?.id||"");}).catch(e=>setError(e.message));},[]);
  const load=()=>{if(!groupe)return;setLoading(true);
    api("/api/skills/matrix?groupe="+encodeURIComponent(groupe)).then(d=>{setData(d);setError("");}).catch(e=>setError(e.message)).finally(()=>setLoading(false));};
  useEffect(()=>{if(groupe){localStorage.setItem("skm_groupe",groupe);setUnite("");load();}},[groupe]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),3200);return()=>clearTimeout(t);},[toast]);

  const index=useMemo(()=>evaluationIndex(data?.evaluations),[data]);
  const activeElements=useMemo(()=>(data?.elements||[]).filter(e=>e.actif!==false),[data]);
  const scoped=useMemo(()=>{
    if(!data)return {elements:[],people:[]};
    const elements=activeElements.filter(e=>(!unite||!e.unite||e.unite===unite)&&(!type||e.type===type));
    const people=data.people.filter(p=>(!unite||p.units.includes(unite)));
    return {elements,people};
  },[data,activeElements,unite,type]);
  const stats=useMemo(()=>matrixStats(scoped.elements,scoped.people,index),[scoped,index]);
  const people=useMemo(()=>scoped.people.filter(p=>(!query||normKey(fullName(p)+" "+p.matricule+" "+p.fonction).includes(normKey(query)))&&(!onlyGaps||stats.byPerson.get(p.id)?.gaps>0||stats.byPerson.get(p.id)?.applicable>stats.byPerson.get(p.id)?.evaluated)),[scoped,query,onlyGaps,stats]);

  if(error&&!ctx)return <div className="skm"><div className="skm-alert">{error}</div></div>;
  if(!ctx)return <div className="skm"><div className="skm-skel"/><div className="skm-skel tall"/></div>;
  const droits=ctx.droits,group=ctx.groups.find(g=>g.id===groupe);
  if(!ctx.groups.length)return <div className="skm"><div className="skm-empty"><GraduationCap/>Aucune unité des groupes Stérile, OSD, Électricité ou Instrumentation ne vous est affectée.</div></div>;

  const saveLevel=async(p,e,niveau,commentaire)=>{
    const r=await api("/api/skills/evaluation",{method:"PUT",body:JSON.stringify({groupe,effectif_id:p.id,element_id:e.id,niveau,commentaire})});
    setData(d=>({...d,evaluations:[...d.evaluations.filter(x=>!(String(x.effectif_id)===String(p.id)&&x.element_id===e.id)),...(r.evaluation?[r.evaluation]:[])]}));
    setToast(fullName(p)+" · "+e.code+" : "+(niveau===null?"évaluation effacée":levelLabel(niveau)));
  };
  const exportXlsx=()=>download("/api/skills/export?groupe="+groupe+(unite?"&unite="+encodeURIComponent(unite):""),"Skill_matrix.xlsx").catch(e=>setError(e.message));
  const unitsCount=u=>(data?.people||[]).filter(p=>p.units.includes(u)).length;

  return <div className="skm">
    <ModuleHead module="skills" title="Matrice des compétences" subtitle="Qui sait intervenir sur quelle machine, avec quel niveau. Chaque groupe a ses propres machines et compétences.">
      <HeadRing value={stats.pct} label={<>Couverture<br/>{group?.label}{unite?" · "+unitName(unite):""}</>}/></ModuleHead>

    <div className="skm-groups" role="tablist" aria-label="Groupe">{ctx.groups.map(g=>
      <button key={g.id} type="button" role="tab" aria-selected={g.id===groupe} className={g.id===groupe?"active":""} onClick={()=>setGroupe(g.id)}>
        <strong>{g.label}</strong><small>{g.service}{" · "}{g.units.length>4?g.units.length+" unités":g.units.length?g.units.map(unitName).join(" · "):"aucune unité"}</small></button>)}</div>

    {group&&group.units.length>1&&<div className="skm-units" role="group" aria-label="Unité">
      <button type="button" className={!unite?"active":""} onClick={()=>setUnite("")}>Tout {group.label}</button>
      {group.units.map(u=><button type="button" key={u} className={unite===u?"active":""} onClick={()=>setUnite(u)}>{unitName(u)}<em>{unitsCount(u)}</em></button>)}
    </div>}

    <div className="skm-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab==="matrice"} className={tab==="matrice"?"active":""} onClick={()=>setTab("matrice")}><Grid3x3/> Matrice</button>
      {droits.configure&&<button type="button" role="tab" aria-selected={tab==="config"} className={tab==="config"?"active":""} onClick={()=>setTab("config")}><Settings2/> Machines et compétences</button>}
      <span className="skm-spacer"/>
      <button type="button" className="skm-btn" onClick={exportXlsx} disabled={!data}><Download/> Exporter Excel</button>
      {droits.evaluate&&<button type="button" className="skm-btn" onClick={()=>setImporting(true)} disabled={!data}><Upload/> Importer Excel</button>}
    </div>

    {error&&<div className="skm-alert">{error}<button type="button" onClick={()=>setError("")} aria-label="Fermer"><X/></button></div>}
    {loading&&!data?<div className="skm-skel tall"/>:!data?null:tab==="config"?
      <SkillConfig api={api} groupe={groupe} group={group} data={data} reload={load} onToast={setToast} canDelete={droits.supprimer}/>:
      <>
        <div className="skm-kpis">
          <Kpi icon={Users} label="Personnes" value={scoped.people.length}/>
          <Kpi icon={Cog} label="Machines" value={scoped.elements.filter(e=>e.type==="machine").length}/>
          <Kpi icon={Sparkles} label="Compétences" value={scoped.elements.filter(e=>e.type==="competence").length}/>
          <Kpi icon={Target} label="Écarts à combler" value={stats.gaps} tone={stats.gaps?"bad":"ok"} note={stats.missing?stats.missing+" cases non évaluées":"Tout est évalué"}/>
          <Kpi icon={TriangleAlert} label="Éléments à risque" value={stats.risks.length} tone={stats.risks.length?"warn":"ok"} note="Moins de 2 personnes qualifiées"/>
        </div>

        <div className="skm-toolbar">
          <label className="skm-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nom, matricule, fonction…"/></label>
          <select value={type} onChange={e=>setType(e.target.value)} aria-label="Type"><option value="">Machines et compétences</option><option value="machine">Machines</option><option value="competence">Compétences</option></select>
          <label className="skm-check"><input type="checkbox" checked={onlyGaps} onChange={e=>setOnlyGaps(e.target.checked)}/> Écarts seulement</label>
          {droits.supprimer&&data.exclus?.length>0&&<button type="button" className="skm-btn" onClick={()=>setShowExclus(true)}><UserRound/> Personnes retirées ({data.exclus.length})</button>}
          <div className="skm-seg" role="group" aria-label="Affichage">
            <button type="button" className={view==="matrice"?"active":""} onClick={()=>setView("matrice")}><Grid3x3/> Matrice</button>
            <button type="button" className={view==="cartes"?"active":""} onClick={()=>setView("cartes")}><UserRound/> Personnes</button>
          </div>
        </div>
        <Legend/>
        {!scoped.elements.length?<div className="skm-empty"><Settings2/>{activeElements.length?"Aucun élément pour ces filtres.":droits.configure?"Aucune machine ni compétence dans ce groupe. Ajoutez-les dans l'onglet « Machines et compétences ».":"L'administrateur n'a pas encore défini les machines et compétences de ce groupe."}
          {droits.configure&&!activeElements.length&&<button type="button" className="skm-btn go" onClick={()=>setTab("config")}><Settings2/> Configurer le groupe</button>}</div>:
        !people.length?<div className="skm-empty"><Users/>{scoped.people.length?"Aucune personne pour ces filtres.":"Personne du service "+(group?.service||"")+" n'est affecté à ces unités dans l'Effectif."}</div>:
        view==="matrice"?<Matrix elements={scoped.elements} people={people} index={index} stats={stats} canEdit={droits.evaluate}
          onCell={(p,e)=>setCell({p,e})} onPerson={setPerson} onElement={setElement}/>:
        <Cards elements={scoped.elements} people={people} index={index} stats={stats} onPerson={setPerson}/>}
      </>}

    {cell&&<CellEditor api={api} groupe={groupe} person={cell.p} element={cell.e} evaluation={index.get(cell.p.id+":"+cell.e.id)} canEdit={droits.evaluate}
      onClose={()=>setCell(null)} onSave={async(n,c)=>{await saveLevel(cell.p,cell.e,n,c);setCell(null);}}/>}
    {person&&<PersonPanel person={person} elements={scoped.elements} index={index} stats={stats.byPerson.get(person.id)} canEdit={droits.evaluate}
      onClose={()=>setPerson(null)} onCell={e=>setCell({p:person,e})}
      canDelete={droits.supprimer} onDelete={async()=>{await api("/api/skills/exclusions",{method:"POST",body:JSON.stringify({groupe,effectif_id:person.id})});setToast(fullName(person)+" retiré(e) de la matrice.");setPerson(null);load();}}/>}
    {element&&<ElementPanel element={element} people={scoped.people} index={index} stats={stats.byElement.get(element.id)} onClose={()=>setElement(null)}
      canDelete={droits.supprimer} onDelete={async()=>{await api("/api/skills/elements/"+element.id,{method:"DELETE"});setToast(element.code+" retiré de la matrice.");setElement(null);load();}}
      canEdit={droits.evaluate} onCell={p=>setCell({p,e:element})}/>}
    {importing&&<ImportDialog api={api} groupe={groupe} group={group} onClose={()=>setImporting(false)} onDone={msg=>{setImporting(false);setToast(msg);load();}}/>}
    {showExclus&&<Drawer title="Personnes retirées" subtitle={"Groupe "+(group?.label||"")+" · niveaux conservés"} onClose={()=>setShowExclus(false)}>
      {!(data?.exclus||[]).length?<div className="skm-empty">Aucune personne retirée.</div>:data.exclus.map(p=><div key={p.id} className="skm-row">
        <span className="skm-avatar">{initials(p)}</span><span><strong>{fullName(p)}</strong><small>{p.fonction} · retiré(e) par {p.exclu_par||"—"} le {when(p.exclu_le)}</small></span>
        <button type="button" className="skm-btn" onClick={()=>api("/api/skills/exclusions?groupe="+groupe+"&effectif_id="+encodeURIComponent(p.id),{method:"DELETE"}).then(()=>{setToast(fullName(p)+" réintégré(e).");if(data.exclus.length<=1)setShowExclus(false);load();}).catch(e=>setError(e.message))}>Réintégrer</button></div>)}
    </Drawer>}
    {toast&&<div className="skm-toast" role="status"><Check/> {toast}</div>}
  </div>;
}

const Kpi=({icon:Icon,label,value,note,tone})=><div className={"skm-kpi "+(tone||"")}><span className="skm-kpiIcon"><Icon/></span><div><small>{label}</small><strong>{value}</strong>{note&&<em>{note}</em>}</div></div>;

function Legend(){
  return <div className="skm-legend">
    {LEVELS.map(l=><span key={l.value} title={l.desc}><Ball level={l.value} status="ok" size={18}/><b>{l.value}</b> {l.label}</span>)}
    <span className="sep"/>
    <span><i className="dot ok"/>Requis atteint</span><span><i className="dot warn"/>−1 niveau</span><span><i className="dot bad"/>−2 ou plus</span><span><i className="dot none"/>Non évalué</span>
  </div>;
}

function Matrix({elements,people,index,stats,canEdit,onCell,onPerson,onElement}){
  return <Paged rows={people} resetKey={people.map(p=>p.id).join()} unit="personne(s)">{pageRows=><div className="skm-matrixWrap" role="region" aria-label="Skill matrix" tabIndex={0}>
    <table className="skm-matrix">
      <thead><tr>
        <th className="skm-corner"><span>Personne</span><small>{people.length} pers. · {elements.length} éléments</small></th>
        {elements.map(e=>{const s=stats.byElement.get(e.id);return <th key={e.id} className={"skm-colHead "+e.type+(s&&s.applicable&&s.qualified<2?" risk":"")}>
          <button type="button" onClick={()=>onElement(e)} title={e.libelle+" — niveau requis "+e.niveau_requis}>
            <span className="skm-vert">{e.libelle}</span>
            <span className="skm-code">{e.code}</span>
            <span className="skm-req">{e.type==="machine"?<Cog/>:<Sparkles/>}≥{e.niveau_requis??DEFAULT_REQUIRED}</span>
          </button></th>;})}
        <th className="skm-totHead">Couverture</th>
      </tr></thead>
      <tbody>{pageRows.map(p=>{const s=stats.byPerson.get(p.id);return <tr key={p.id}>
        <th scope="row" className="skm-person"><button type="button" onClick={()=>onPerson(p)}>
          <span className="skm-avatar">{initials(p)}</span><span><strong>{fullName(p)}</strong><small>{p.fonction||p.matricule}{p.units.length?" · "+p.units.map(u=>unitName(u)).join(", "):""}</small></span></button></th>
        {elements.map(e=>{const ev=index.get(p.id+":"+e.id),st=cellStatus(e,p,ev?.niveau);
          return <td key={e.id} className={"skm-cell "+st}>{st==="na"?<Ball status="na"/>:
            <button type="button" disabled={!canEdit&&!ev} onClick={()=>onCell(p,e)} aria-label={fullName(p)+", "+e.code+" : "+(ev?levelLabel(ev.niveau):"non évalué")+", requis "+e.niveau_requis}
              title={(ev?levelLabel(ev.niveau)+" ("+ev.niveau+")":"Non évalué")+" · requis "+e.niveau_requis+" · "+STATUS_LABEL[st]}>
              <Ball level={ev?.niveau} status={st}/></button>}</td>;})}
        <td className="skm-tot"><strong>{s?.pct==null?"—":s.pct+"%"}</strong><Bar value={s?.pct}/></td>
      </tr>;})}</tbody>
      <tfoot><tr><th className="skm-corner foot">Qualifiés / concernés</th>
        {elements.map(e=>{const s=stats.byElement.get(e.id);return <td key={e.id} className={"skm-foot"+(s.applicable&&s.qualified<2?" risk":"")} title={s.qualified+" qualifié(s) sur "+s.applicable}>
          <strong>{s.qualified}</strong><small>/{s.applicable}</small></td>;})}
        <td className="skm-tot"><strong>{stats.pct==null?"—":stats.pct+"%"}</strong></td></tr></tfoot>
    </table>
  </div>}</Paged>;
}

function Cards({elements,people,index,stats,onPerson}){
  return <Paged rows={people} resetKey={people.map(p=>p.id).join()} unit="personne(s)">{pageRows=><div className="skm-cards">{pageRows.map(p=>{const s=stats.byPerson.get(p.id);
    const list=elements.filter(e=>applies(e,p));
    return <button type="button" key={p.id} className="skm-card" onClick={()=>onPerson(p)}>
      <div className="skm-cardHead"><span className="skm-avatar lg">{initials(p)}</span><span><strong>{fullName(p)}</strong><small>{p.fonction||"—"} · {p.units.map(u=>unitName(u)).join(", ")}</small></span><Ring value={s?.pct} size={52} stroke={6}/></div>
      <div className="skm-cardBalls">{list.slice(0,24).map(e=>{const ev=index.get(p.id+":"+e.id);return <span key={e.id} title={e.code+" : "+(ev?levelLabel(ev.niveau):"non évalué")}><Ball level={ev?.niveau} status={cellStatus(e,p,ev?.niveau)} size={18}/></span>;})}{list.length>24&&<em>+{list.length-24}</em>}</div>
      <div className="skm-cardStats"><span className="ok">{s.qualified} qualifié{s.qualified>1?"s":""}</span><span className="bad">{s.gaps} écart{s.gaps>1?"s":""}</span><span>{s.applicable-s.evaluated} non évalué{s.applicable-s.evaluated>1?"s":""}</span></div>
    </button>;})}</div>}</Paged>;
}

function Drawer({title,subtitle,onClose,children,head}){
  useEffect(()=>{const k=e=>e.key==="Escape"&&onClose();window.addEventListener("keydown",k);return()=>window.removeEventListener("keydown",k);},[]);
  return <div className="skm-drawerBack" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
    <aside className="skm-drawer" role="dialog" aria-modal="true" aria-label={title}>
      <header><div>{head}<span><h3>{title}</h3>{subtitle&&<small>{subtitle}</small>}</span></div><button type="button" className="skm-x" onClick={onClose} aria-label="Fermer"><X/></button></header>
      <div className="skm-drawerBody">{children}</div>
    </aside></div>;
}

function PersonPanel({person,elements,index,stats,canEdit,onClose,onCell,canDelete,onDelete}){
  const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const list=elements.filter(e=>applies(e,person)).map(e=>{const ev=index.get(person.id+":"+e.id);return {e,ev,st:cellStatus(e,person,ev?.niveau)};});
  const groups=[["bad","Écarts importants (plan de formation prioritaire)"],["warn","À consolider (1 niveau sous le requis)"],["none","Non évalués"],["ok","Niveau requis atteint"]];
  return <Drawer title={fullName(person)} subtitle={[person.matricule,person.fonction,person.units.map(u=>unitName(u)).join(", ")].filter(Boolean).join(" · ")}
    head={<span className="skm-avatar lg">{initials(person)}</span>} onClose={onClose}>
    <div className="skm-summary"><Ring value={stats?.pct} size={84} stroke={8}/><div>
      <p><b>{stats?.qualified||0}</b> qualifié(s) sur <b>{stats?.applicable||0}</b> éléments concernés</p>
      <p><span className="skm-pill bad">{stats?.gaps||0} écart(s)</span> <span className="skm-pill">{(stats?.applicable||0)-(stats?.evaluated||0)} non évalué(s)</span> <span className="skm-pill ok">{list.filter(x=>x.ev?.niveau===4).length} expert</span></p></div></div>
    {groups.map(([st,label])=>{const rows=list.filter(x=>x.st===st);if(!rows.length)return null;return <section key={st} className="skm-section"><h4><i className={"dot "+st}/>{label}<em>{rows.length}</em></h4>
      {rows.map(({e,ev})=><button type="button" key={e.id} className="skm-row" onClick={()=>onCell(e)} disabled={!canEdit&&!ev}>
        <Ball level={ev?.niveau} status={st}/><span><strong>{e.libelle}</strong><small>{e.code} · {ELEMENT_TYPES[e.type]}{e.unite?" · "+unitName(e.unite):""}</small></span>
        <span className="skm-rowLvl">{ev?levelLabel(ev.niveau):"—"}<small>requis {e.niveau_requis}</small></span></button>)}</section>;})}
    {canDelete&&<section className="skm-danger">
      {!confirm?<button type="button" className="skm-btn del" onClick={()=>setConfirm(true)}><Trash2/> Retirer de la matrice</button>:<>
        <p>Retirer {fullName(person)} de ce groupe ? Sa fiche Effectif ne change pas et ses niveaux sont conservés : vous pourrez le/la réintégrer depuis « Personnes retirées ».</p>
        {err&&<div className="skm-alert">{err}</div>}
        <div className="skm-dangerActions"><button type="button" className="skm-btn" onClick={()=>setConfirm(false)} disabled={busy}>Annuler</button>
          <button type="button" className="skm-btn del solid" disabled={busy} onClick={async()=>{setBusy(true);setErr("");try{await onDelete();}catch(e){setErr(e.message);setBusy(false);}}}><Trash2/> {busy?"Retrait…":"Confirmer"}</button></div></>}
    </section>}
  </Drawer>;
}

function ElementPanel({element,people,index,stats,onClose,canEdit,onCell,canDelete,onDelete}){
  const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const rows=people.filter(p=>applies(element,p)).map(p=>({p,ev:index.get(p.id+":"+element.id)})).sort((a,b)=>(b.ev?.niveau??-1)-(a.ev?.niveau??-1)||fullName(a.p).localeCompare(fullName(b.p)));
  const dist=LEVELS.map(l=>rows.filter(r=>r.ev?.niveau===l.value).length),max=Math.max(1,...dist);
  return <Drawer title={element.libelle} subtitle={element.code+" · "+ELEMENT_TYPES[element.type]+(element.categorie?" · "+element.categorie:"")+(element.unite?" · "+unitName(element.unite):" · tout le groupe")}
    head={<span className={"skm-typeIcon "+element.type}>{element.type==="machine"?<Cog/>:<Sparkles/>}</span>} onClose={onClose}>
    <div className="skm-summary"><Ring value={stats?.pct} size={84} stroke={8}/><div>
      <p><b>{stats?.qualified||0}</b> personne(s) au niveau requis ({element.niveau_requis}) sur <b>{stats?.applicable||0}</b></p>
      {stats&&stats.applicable>0&&stats.qualified<2&&<p className="skm-risk"><TriangleAlert/> Élément à risque : moins de 2 personnes qualifiées.</p>}</div></div>
    <div className="skm-dist">{LEVELS.map((l,i)=><div key={l.value}><span>{l.value}</span><i style={{height:(dist[i]/max*100)+"%"}} className={l.value>=element.niveau_requis?"ok":"low"}/><small>{dist[i]}</small></div>)}</div>
    <section className="skm-section"><h4>Personnes concernées<em>{rows.length}</em></h4>
      {rows.map(({p,ev})=>{const st=cellStatus(element,p,ev?.niveau);return <button type="button" key={p.id} className="skm-row" onClick={()=>onCell(p)} disabled={!canEdit&&!ev}>
        <Ball level={ev?.niveau} status={st}/><span><strong>{fullName(p)}</strong><small>{p.fonction||p.matricule}</small></span><span className="skm-rowLvl">{ev?levelLabel(ev.niveau):"Non évalué"}{ev&&<small>{when(ev.date_evaluation)}</small>}</span></button>;})}
    </section>
    {canDelete&&<section className="skm-danger">
      {!confirm?<button type="button" className="skm-btn del" onClick={()=>setConfirm(true)}><Trash2/> Retirer de la matrice</button>:<>
        <p>Retirer « {element.libelle} » ? La colonne et ses {stats?.evaluated||0} niveau(x) seront supprimés. L'historique garde une trace.</p>
        {err&&<div className="skm-alert">{err}</div>}
        <div className="skm-dangerActions"><button type="button" className="skm-btn" onClick={()=>setConfirm(false)} disabled={busy}>Annuler</button>
          <button type="button" className="skm-btn del solid" disabled={busy} onClick={async()=>{setBusy(true);setErr("");try{await onDelete();}catch(e){setErr(e.message);setBusy(false);}}}><Trash2/> {busy?"Suppression…":"Confirmer"}</button></div></>}
    </section>}
  </Drawer>;
}

function CellEditor({api,groupe,person,element,evaluation,canEdit,onClose,onSave}){
  const [level,setLevel]=useState(evaluation?.niveau??null),[comment,setComment]=useState(evaluation?.commentaire||"");
  const [busy,setBusy]=useState(false),[err,setErr]=useState(""),[history,setHistory]=useState(null);
  useEffect(()=>{api("/api/skills/historique?groupe="+groupe+"&effectif_id="+encodeURIComponent(person.id)+"&element_id="+element.id).then(setHistory).catch(()=>setHistory([]));},[]);
  useEffect(()=>{const k=e=>e.key==="Escape"&&onClose();window.addEventListener("keydown",k);return()=>window.removeEventListener("keydown",k);},[]);
  const submit=async n=>{setBusy(true);setErr("");try{await onSave(n,comment);}catch(e){setErr(e.message);setBusy(false);}};
  return <div className="skm-drawerBack center" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
    <div className="skm-editor" role="dialog" aria-modal="true" aria-label="Évaluer le niveau">
      <header><div><small>{element.code} · {ELEMENT_TYPES[element.type]} · requis {element.niveau_requis}</small><h3>{element.libelle}</h3><p><UserRound/> {fullName(person)}</p></div>
        <button type="button" className="skm-x" onClick={onClose} aria-label="Fermer"><X/></button></header>
      <div className="skm-levels">{LEVELS.map(l=>{const st=cellStatus(element,person,l.value);return <button type="button" key={l.value} disabled={!canEdit||busy}
        className={"skm-level "+st+(level===l.value?" active":"")} onClick={()=>setLevel(l.value)} aria-pressed={level===l.value}>
        <Ball level={l.value} status={st} size={30}/><span><strong>{l.value} · {l.label}</strong><small>{l.desc}</small></span>{level===l.value&&<Check className="tick"/>}</button>;})}</div>
      {canEdit&&<label className="skm-comment"><span>Commentaire (formation suivie, date de recyclage…)</span><textarea rows={2} maxLength={300} value={comment} onChange={e=>setComment(e.target.value)}/></label>}
      {evaluation&&<p className="skm-meta">Dernière évaluation : {levelLabel(evaluation.niveau)} par {evaluation.evalue_par||"—"} le {when(evaluation.date_evaluation)}{!canEdit&&evaluation.commentaire?" · "+evaluation.commentaire:""}</p>}
      {history&&history.length>0&&<details className="skm-history"><summary><History/> Historique ({history.length})</summary>
        <ul>{history.map(h=><li key={h.id}><b>{h.ancien_niveau??"—"} → {h.nouveau_niveau??"effacé"}</b> · {h.auteur||"—"} · {when(h.created_at)}{h.source==="excel"?" · import Excel":""}{h.commentaire?" · "+h.commentaire:""}</li>)}</ul></details>}
      {err&&<div className="skm-alert">{err}</div>}
      {canEdit&&<footer>{evaluation&&<button type="button" className="skm-btn del" disabled={busy} onClick={()=>submit(null)}>Effacer l'évaluation</button>}
        <span className="skm-spacer"/><button type="button" className="skm-btn" onClick={onClose}>Annuler</button>
        <button type="button" className="skm-btn go" disabled={busy||level===null} onClick={()=>submit(level)}><Check/> {busy?"Enregistrement…":"Enregistrer"}</button></footer>}
    </div></div>;
}

function ImportDialog({api,groupe,group,onClose,onDone}){
  const [file,setFile]=useState(null),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[force,setForce]=useState(false);
  const payload=useRef("");
  const analyse=async f=>{setFile(f);setPreview(null);setErr("");if(!f)return;setBusy(true);
    try{payload.current=await toBase64(f);setPreview(await api("/api/skills/import",{method:"POST",body:JSON.stringify({groupe,file:payload.current,apply:false})}));}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  const apply=async()=>{setBusy(true);setErr("");
    try{const r=await api("/api/skills/import",{method:"POST",body:JSON.stringify({groupe,file:payload.current,apply:true,ignorer_erreurs:force})});onDone(r.modifies+" niveau(x) mis à jour depuis Excel.");}
    catch(e){setErr(e.message);setBusy(false);}};
  return <div className="skm-drawerBack center" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
    <div className="skm-editor wide" role="dialog" aria-modal="true" aria-label="Importer Excel">
      <header><div><small>Groupe {group?.label}</small><h3><FileSpreadsheet/> Importer les niveaux depuis Excel</h3><p>Utilisez le fichier exporté : seule la feuille « Matrice » est relue. Un aperçu s'affiche avant tout enregistrement.</p></div>
        <button type="button" className="skm-x" onClick={onClose} aria-label="Fermer"><X/></button></header>
      <label className={"skm-drop"+(file?" has":"")}><input type="file" accept=".xlsx" onChange={e=>analyse(e.target.files?.[0]||null)}/><Upload/><strong>{file?file.name:"Choisir un fichier .xlsx"}</strong><small>3 Mo maximum</small></label>
      {busy&&!preview&&<p className="skm-meta">Analyse du fichier…</p>}
      {err&&<div className="skm-alert">{err}</div>}
      {preview&&<div className="skm-preview">
        <div className="skm-kpis small"><Kpi icon={Check} label="Changements" value={preview.changements} tone={preview.changements?"ok":""}/><Kpi icon={Award} label="Identiques" value={preview.identiques}/><Kpi icon={TriangleAlert} label="Erreurs" value={preview.nb_erreurs} tone={preview.nb_erreurs?"bad":"ok"}/></div>
        {preview.codes_inconnus?.length>0&&<p className="skm-meta">Colonnes ignorées (codes inconnus dans ce groupe) : {preview.codes_inconnus.join(", ")}</p>}
        {preview.erreurs?.length>0&&<ul className="skm-errors">{preview.erreurs.map((e,i)=><li key={i}>{e}</li>)}{preview.nb_erreurs>preview.erreurs.length&&<li>… et {preview.nb_erreurs-preview.erreurs.length} autre(s)</li>}</ul>}
        {preview.apercu?.length>0&&<Paged rows={preview.apercu} unit="changement(s)">{pageRows=><table className="skm-table"><thead><tr><th>Personne</th><th>Élément</th><th>Avant</th><th>Après</th></tr></thead>
          <tbody>{pageRows.map((c,i)=><tr key={i}><td>{c.personne}</td><td>{c.code}</td><td>{c.ancien??"—"}</td><td><b>{c.niveau}</b></td></tr>)}</tbody></table>}</Paged>}
        {preview.changements>preview.apercu?.length&&<p className="skm-meta">… et {preview.changements-preview.apercu.length} autre(s) changement(s).</p>}
        {preview.nb_erreurs>0&&preview.changements>0&&<label className="skm-check"><input type="checkbox" checked={force} onChange={e=>setForce(e.target.checked)}/> Importer quand même les lignes valides</label>}
      </div>}
      <footer><span className="skm-spacer"/><button type="button" className="skm-btn" onClick={onClose}>Annuler</button>
        <button type="button" className="skm-btn go" disabled={busy||!preview||!preview.changements||(preview.nb_erreurs>0&&!force)} onClick={apply}><Check/> {busy&&preview?"Import…":"Enregistrer "+(preview?.changements||0)+" changement(s)"}</button></footer>
    </div></div>;
}
