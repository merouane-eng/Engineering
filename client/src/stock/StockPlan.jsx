// Emplacements et plan 2D des magasins : création, placement sur la grille, contenu de chaque emplacement,
// recherche d'une pièce avec mise en évidence de son emplacement.
import React,{useEffect,useMemo,useRef,useState} from "react";
import {Search,Plus,MapPin,Pencil,Move,X,Grid3x3,PackageSearch,Package,LocateFixed,EyeOff,Trash2} from "lucide-react";
import {fmt,Modal,Notice,Field,ExcelTools} from "./stockShared.jsx";
import {useRowLimit,RowLimitBar} from "../table/RowLimit.jsx";

export const PLACE_TYPES=["Rayonnage","Armoire","Étagère","Bac","Zone au sol","Palette","Tiroir"];
const TYPE_TONE={"Rayonnage":"t1","Armoire":"t2","Étagère":"t3","Bac":"t4","Zone au sol":"t5","Palette":"t6","Tiroir":"t7"};

// Cases occupées par les emplacements placés (pour refuser les chevauchements).
export function occupiedCells(list,exceptId){
  const set=new Set();
  for(const e of list){if(e.id===exceptId||e.pos_x==null||e.pos_y==null)continue;
    for(let x=e.pos_x;x<e.pos_x+(e.largeur||1);x++)for(let y=e.pos_y;y<e.pos_y+(e.hauteur||1);y++)set.add(x+":"+y);}
  return set;
}
export function fits(list,cols,rows,{x,y,w,h},exceptId){
  if(x<0||y<0||x+w>cols||y+h>rows)return false;
  const occ=occupiedCells(list,exceptId);
  for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)if(occ.has(i+":"+j))return false;
  return true;
}

export function StockPlan({api,ctx,reloadCtx,openPiece,focus}){
  const mags=ctx.magasins.filter(m=>m.statut==="Actif"&&(ctx.admin||ctx.mes_magasins.includes(m.id)));
  const first=focus?.magasin_id||ctx.mes_magasins.find(id=>mags.some(m=>m.id===id))||mags[0]?.id||"";
  const [magId,setMagId]=useState(first),[plan,setPlan]=useState(null),[err,setErr]=useState(""),[msg,setMsg]=useState(null);
  const [sel,setSel]=useState(focus?.emplacement_id||null),[edit,setEdit]=useState(false),[placing,setPlacing]=useState(null),[form,setForm]=useState(null);
  const sansLim=useRowLimit(plan?.sans_emplacement||[],5); // liste courte (5), « Afficher tout » pour tout voir
  const [q,setQ]=useState(focus?.reference||""),[hits,setHits]=useState([]),[mark,setMark]=useState(new Set(focus?.emplacement_id?[focus.emplacement_id]:[]));
  const canCreate=ctx.droits.stock_magasins.create,canEdit=ctx.droits.stock_magasins.edit;
  const load=()=>{if(!magId)return;setErr("");api("/api/stock/plan/"+magId).then(setPlan).catch(e=>setErr(e.message));};
  useEffect(()=>{setPlan(null);load();},[magId]);
  // Recherche d'une pièce : emplacements où elle se trouve, tous magasins confondus.
  const timer=useRef();
  useEffect(()=>{clearTimeout(timer.current);if(q.trim().length<2){setHits([]);return;}
    timer.current=setTimeout(()=>api("/api/stock/localiser?q="+encodeURIComponent(q.trim())).then(setHits).catch(()=>setHits([])),250);},[q]);
  useEffect(()=>{const ids=new Set();for(const h of hits)for(const l of h.lieux)if(l.magasin_id===Number(magId)&&l.emplacement_id)ids.add(l.emplacement_id);
    if(q.trim().length>=2)setMark(ids);},[hits,magId]);
  const goTo=l=>{if(l.magasin_id!==Number(magId))setMagId(l.magasin_id);setSel(l.emplacement_id);if(l.emplacement_id)setMark(new Set([l.emplacement_id]));};

  if(!mags.length)return <section className="stk-panel"><div className="stk-empty"><MapPin/>Aucun magasin actif. Créez d'abord un magasin dans Configuration › Magasins.</div></section>;
  const all=plan?[...plan.emplacements,...plan.non_places]:[];
  const cur=all.find(e=>e.id===sel);
  const cols=plan?.magasin.colonnes||12,rows=plan?.magasin.lignes||8;
  const occ=occupiedCells(plan?.emplacements||[]);
  const clickCell=async(x,y)=>{
    if(placing){const e=placing;if(!fits(plan.emplacements,cols,rows,{x,y,w:e.largeur||1,h:e.hauteur||1},e.id))return setMsg({err:"L'emplacement ne tient pas ici : il dépasse du plan ou chevauche un autre emplacement."});
      try{await api("/api/stock/emplacements/"+e.id,{method:"PUT",body:JSON.stringify({pos_x:x,pos_y:y})});setPlacing(null);setSel(e.id);setMsg({ok:e.code+" placé sur le plan."});load();reloadCtx();}catch(er){setMsg({err:er.message});}
      return;}
    if(edit&&canCreate)setForm({code:"",nom:"",type:"Rayonnage",largeur:1,hauteur:1,pos_x:x,pos_y:y});
  };
  const state=e=>!e.pieces.length?"vide":e.alerte?"alerte":"plein";
  return <section className="stk-panel stk-plan">
    <div className="stk-toolbar wrap">
      <select value={magId} onChange={e=>{setMagId(Number(e.target.value));setSel(null);setPlacing(null);}} aria-label="Magasin">
        {mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}</select>
      <div className="stk-search stk-planSearch"><PackageSearch/><input placeholder="Localiser une pièce : référence, désignation…" value={q} onChange={e=>setQ(e.target.value)} aria-label="Localiser une pièce"/>
        {q&&<button type="button" className="stk-icon" aria-label="Effacer" onClick={()=>{setQ("");setMark(new Set());}}><X/></button>}</div>
      {(canCreate||canEdit)&&<button type="button" className={edit?"primary":"stk-ghost"} aria-pressed={edit} onClick={()=>{setEdit(!edit);setPlacing(null);}}><Pencil/> {edit?"Terminer":"Modifier le plan"}</button>}
      <ExcelTools api={api} sheet="emplacements" canImport={canCreate} onImported={()=>{reloadCtx?.();load();}}/>
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {err&&<Notice message={{err}}/>}
    {q.trim().length>=2&&<div className="stk-locate">
      {!hits.length?<span className="stk-muted">Aucune pièce trouvée pour « {q.trim()} ».</span>:hits.slice(0,6).map(h=><div key={h.piece_id} className="stk-locateRow">
        <button type="button" className="stk-link" onClick={()=>openPiece(h.piece_id)}><strong>{h.reference}</strong> {h.designation}</button>
        <div className="stk-chips">{h.lieux.length?h.lieux.map((l,i)=><button type="button" key={i} className={"stk-chip"+(l.magasin_id===Number(magId)?" on":"")} onClick={()=>goTo(l)}>
          <LocateFixed/>{l.magasin}{l.emplacement?" · "+l.emplacement:" · sans emplacement"}{l.quantite>0?" · "+fmt(l.quantite):" · vide"}</button>):<span className="stk-muted">Pas encore rangée</span>}</div></div>)}
    </div>}
    {!plan?<div className="stk-skel tall"/>:<div className="stk-planBody">
      <div className="stk-planWrap">
        <div className="stk-planHead">
          <strong>{plan.magasin.code}</strong><span>{cols} × {rows} cases · {plan.emplacements.length} emplacement(s) sur le plan</span>
          {edit&&canEdit&&<PlanSize api={api} plan={plan} onDone={()=>{load();reloadCtx();}} onError={m=>setMsg({err:m})}/>}
        </div>
        {placing&&<div className="stk-planHint"><Move/> Cliquez sur une case libre pour placer <b>{placing.code}</b> ({placing.largeur||1} × {placing.hauteur||1}). <button type="button" className="stk-mini" onClick={()=>setPlacing(null)}>Annuler</button></div>}
        {edit&&!placing&&canCreate&&<div className="stk-planHint"><Plus/> Cliquez sur une case libre pour créer un emplacement à cet endroit.</div>}
        <div className="stk-gridScroll">
          <div className={"stk-grid"+(edit||placing?" editing":"")+(cols>24?" dense":"")} style={cols>24?{gridTemplateColumns:`repeat(${cols},minmax(16px,1fr))`,gridTemplateRows:`repeat(${rows},22px)`,gap:"2px"}:{gridTemplateColumns:`repeat(${cols},minmax(46px,1fr))`,gridTemplateRows:`repeat(${rows},46px)`}} role="grid" aria-label={"Plan du magasin "+plan.magasin.code}>
            {Array.from({length:cols*rows},(_,i)=>{const x=i%cols,y=Math.floor(i/cols);if(occ.has(x+":"+y))return null;
              return (edit||placing)?<button type="button" key={"c"+i} className="stk-cell" style={{gridColumn:x+1,gridRow:y+1}} aria-label={"Case "+(x+1)+", "+(y+1)} onClick={()=>clickCell(x,y)}/>
                :<span key={"c"+i} className="stk-cell" style={{gridColumn:x+1,gridRow:y+1}}/>;})}
            {plan.emplacements.map(e=><button type="button" key={e.id} className={["stk-place",TYPE_TONE[e.type]||"t1",state(e),sel===e.id?"sel":"",mark.has(e.id)?"hit":"",e.actif===false?"off":"",(e.hauteur||1)>=3*(e.largeur||1)&&(e.largeur||1)<=2?"vert":"",cols>24?"dense":""].join(" ")}
              style={{gridColumn:`${e.pos_x+1} / span ${e.largeur||1}`,gridRow:`${e.pos_y+1} / span ${e.hauteur||1}`,...(e.couleur?{"--place":e.couleur}:{})}}
              onClick={()=>setSel(e.id)} title={e.code+(e.nom?" — "+e.nom:"")+" · "+e.pieces.length+" pièce(s)"}>
              <span className="stk-placeCode">{e.code}</span>{(e.hauteur||1)>1||(e.largeur||1)>1?<small>{e.pieces.length?e.pieces.length+" réf.":"vide"}</small>:null}
              {e.pieces.length>0&&<em>{e.pieces.length}</em>}</button>)}
          </div>
        </div>
        <div className="stk-legend"><span><i className="vide"/>Vide</span><span><i className="plein"/>En stock</span><span><i className="alerte"/>Sous le minimum</span><span><i className="hit"/>Pièce recherchée</span></div>
      </div>
      <aside className="stk-planSide">
        {cur?<PlaceCard e={cur} edit={edit&&canEdit} openPiece={openPiece} onClose={()=>setSel(null)} onEdit={()=>setForm(cur)} onMove={()=>{setPlacing(cur);}} onRemove={async()=>{
            try{await api("/api/stock/emplacements/"+cur.id,{method:"PUT",body:JSON.stringify({pos_x:null,pos_y:null})});setMsg({ok:cur.code+" retiré du plan (l'emplacement et son stock sont conservés)."});load();}catch(er){setMsg({err:er.message});}}}
            onDelete={async()=>{
              if(!window.confirm("Supprimer l'emplacement "+cur.code+" ? Il sera aussi retiré des pièces qui y sont rangées."))return;
              try{const r=await api("/api/stock/emplacements/"+cur.id,{method:"DELETE"});setSel(null);
                setMsg({ok:"Emplacement "+r.code+" supprimé"+(r.pieces?" et retiré de "+r.pieces+" pièce(s).":".")});load();reloadCtx();}catch(er){setMsg({err:er.message});}}}/>
          :<div className="stk-planInfo"><Grid3x3/><p>Cliquez sur un emplacement pour voir les pièces qu'il contient.</p></div>}
        {plan.non_places.length>0&&<div className="stk-planList"><h4>Emplacements hors plan ({plan.non_places.length})</h4>
          {plan.non_places.map(e=><div key={e.id} className={"stk-planItem"+(sel===e.id?" sel":"")}><button type="button" className="stk-link" onClick={()=>setSel(e.id)}><strong>{e.code}</strong> {e.nom}<small>{e.pieces.length} pièce(s)</small></button>
            {canEdit&&<button type="button" className="stk-mini" onClick={()=>{setEdit(true);setPlacing(e);}}><Move/> Placer</button>}</div>)}</div>}
        {plan.sans_emplacement.length>0&&<div className="stk-planList"><h4>Rangées sans emplacement ({plan.sans_emplacement.length})</h4>
          {sansLim.visible.map(p=><button key={p.piece_id} type="button" className="stk-planItem stk-link" onClick={()=>openPiece(p.piece_id)}><strong>{p.reference}</strong> {p.designation}<small>{fmt(p.physique)} {p.unite}</small></button>)}<RowLimitBar state={sansLim} unit="pièce(s)"/></div>}
      </aside>
    </div>}
    {form&&<PlaceForm api={api} magasin={plan.magasin} list={plan.emplacements} initial={form} onClose={()=>setForm(null)} onDone={(t,id)=>{setForm(null);setMsg({ok:t});if(id)setSel(id);load();reloadCtx();}}/>}
  </section>;
}

function PlaceCard({e,edit,openPiece,onClose,onEdit,onMove,onRemove,onDelete}){
  return <div className="stk-placeCard">
    <header><span className="stk-code">{e.code}</span><span className="stk-badge muted">{e.type||"Rayonnage"}</span>{e.actif===false&&<span className="stk-badge muted">Inactif</span>}
      <button type="button" className="stk-icon" aria-label="Fermer" onClick={onClose}><X/></button></header>
    {e.nom&&<p>{e.nom}</p>}
    <div className="stk-kpiRow small"><div><span>Références</span><strong>{e.pieces.length}</strong></div><div><span>Quantité</span><strong>{fmt(e.physique)}</strong></div>
      <div><span>Taille</span><strong>{e.largeur||1} × {e.hauteur||1}</strong></div></div>
    {e.pieces.length?<ul className="stk-placePieces">{e.pieces.map(p=><li key={p.piece_id+(p.vide?"v":"")}><button type="button" className="stk-link" onClick={()=>openPiece(p.piece_id)}>
      <strong>{p.reference}</strong><span>{p.designation}</span></button><b className={p.bas?"neg":""}>{p.vide?"vide":fmt(p.physique)}</b>{p.dedie&&<small className="stk-badge info">Dédiée</small>}</li>)}</ul>
      :<div className="stk-empty small"><Package/>Emplacement vide.</div>}
    {edit&&<footer><button type="button" className="stk-mini" onClick={onEdit}><Pencil/> Modifier</button>
      {e.pos_x!=null?<><button type="button" className="stk-mini" onClick={onMove}><Move/> Déplacer</button><button type="button" className="stk-mini" onClick={onRemove}><EyeOff/> Retirer du plan</button></>
        :<button type="button" className="stk-mini" onClick={onMove}><Move/> Placer</button>}
      <button type="button" className="stk-mini danger" onClick={onDelete}><Trash2/> Supprimer</button></footer>}
  </div>;
}

function PlanSize({api,plan,onDone,onError}){
  const [c,setC]=useState(plan.magasin.colonnes),[r,setR]=useState(plan.magasin.lignes);
  const save=async()=>{
    const out=plan.emplacements.find(e=>e.pos_x+(e.largeur||1)>c||e.pos_y+(e.hauteur||1)>r);
    if(out)return onError("Le plan est trop petit pour l'emplacement "+out.code+". Déplacez-le avant de réduire la grille.");
    try{await api("/api/stock/magasins/"+plan.magasin.id+"/plan",{method:"PUT",body:JSON.stringify({colonnes:c,lignes:r})});onDone();}catch(e){onError(e.message);}};
  const changed=c!==plan.magasin.colonnes||r!==plan.magasin.lignes;
  return <div className="stk-planSize"><label>Colonnes<input type="number" min="2" max="40" value={c} onChange={e=>setC(Number(e.target.value)||2)}/></label>
    <label>Lignes<input type="number" min="2" max="40" value={r} onChange={e=>setR(Number(e.target.value)||2)}/></label>
    {changed&&<button type="button" className="stk-mini" onClick={save}>Appliquer</button>}</div>;
}

function PlaceForm({api,magasin,list,initial,onClose,onDone}){
  const [d,setD]=useState({...initial}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
  const submit=async()=>{setBusy(true);setErr("");try{
    const w=Number(d.largeur)||1,h=Number(d.hauteur)||1;
    if(d.pos_x!=null&&!fits(list,magasin.colonnes,magasin.lignes,{x:Number(d.pos_x),y:Number(d.pos_y),w,h},d.id))throw new Error("Avec cette taille, l'emplacement dépasse du plan ou chevauche un autre emplacement.");
    const body={nom:d.nom,type:d.type,largeur:w,hauteur:h,couleur:d.couleur||null,pos_x:d.pos_x,pos_y:d.pos_y,actif:d.actif!==false};
    const out=d.id?await api("/api/stock/emplacements/"+d.id,{method:"PUT",body:JSON.stringify(body)})
      :await api("/api/stock/magasins/"+magasin.id+"/emplacements",{method:"POST",body:JSON.stringify({...body,code:d.code})});
    onDone(d.id?"Emplacement "+d.code+" modifié.":"Emplacement "+String(d.code).toUpperCase()+" créé dans "+magasin.code+".",out?.id);}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Emplacement "+d.code:"Nouvel emplacement — "+magasin.code} onClose={onClose} onSubmit={submit} busy={busy}>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      <Field label="Code"><input value={d.code||""} disabled={Boolean(d.id)} onChange={e=>set("code",e.target.value.toUpperCase())} required maxLength={40} placeholder="ex. A-01"/></Field>
      <Field label="Type"><select value={d.type||"Rayonnage"} onChange={e=>set("type",e.target.value)}>{PLACE_TYPES.map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="Description" full><input value={d.nom||""} onChange={e=>set("nom",e.target.value)} maxLength={120} placeholder="Allée A, étagère 1, niveau 3"/></Field>
      <Field label="Largeur (cases)"><input type="number" min="1" max="40" value={d.largeur||1} onChange={e=>set("largeur",e.target.value)}/></Field>
      <Field label="Hauteur (cases)"><input type="number" min="1" max="40" value={d.hauteur||1} onChange={e=>set("hauteur",e.target.value)}/></Field>
      <Field label="Couleur (facultatif)"><div className="stk-inline"><input type="color" value={d.couleur||"#2f6f8f"} onChange={e=>set("couleur",e.target.value)}/>{d.couleur&&<button type="button" className="stk-mini" onClick={()=>set("couleur","")}>Par défaut</button>}</div></Field>
      {d.pos_x!=null&&<Field label="Position"><input value={"Colonne "+(Number(d.pos_x)+1)+", ligne "+(Number(d.pos_y)+1)} disabled/></Field>}
      {d.id&&<label className="stk-check"><input type="checkbox" checked={d.actif!==false} onChange={e=>set("actif",e.target.checked)}/> Emplacement actif</label>}
    </div>
  </Modal>;
}
