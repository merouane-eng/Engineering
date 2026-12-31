// Emplacements et plan 2D des magasins : création, placement sur la grille, contenu de chaque emplacement,
// recherche d'une pièce avec mise en évidence de son emplacement.
import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Search,Plus,MapPin,Pencil,Move,X,Grid3x3,PackageSearch,Package,LocateFixed,EyeOff,Trash2,Maximize2,Minimize2,ZoomIn,ZoomOut} from "lucide-react";
import {fmt,Modal,Notice,Field,ExcelTools,useMouvement} from "./stockShared.jsx";
import {usePager,Pager} from "../table/Pager.jsx";

export const PLACE_TYPES=["Rayonnage","Armoire","Étagère","Bac","Zone au sol","Palette","Tiroir"];
const TYPE_TONE={"Rayonnage":"t1","Armoire":"t2","Étagère":"t3","Bac":"t4","Zone au sol":"t5","Palette":"t6","Tiroir":"t7"};

// Dimensions réelles (facultatives) : « 7 × 0,6 m » puis « 6 ét. · H 2,4 m » sur le plan, en toutes lettres dans l'infobulle.
const sol=e=>e.longueur_m&&e.largeur_m?fmt(e.longueur_m)+" × "+fmt(e.largeur_m)+" m":e.longueur_m?"L "+fmt(e.longueur_m)+" m":e.largeur_m?"l "+fmt(e.largeur_m)+" m":"";
const measures=e=>[e.nb_etageres?e.nb_etageres+" ét.":"",e.hauteur_m?"H "+fmt(e.hauteur_m)+" m":""].filter(Boolean).join(" · ");
const measuresLong=e=>(e.nb_etageres?" · "+e.nb_etageres+" étagère(s)":"")+(e.longueur_m?" · "+fmt(e.longueur_m)+" m de long":"")+(e.largeur_m?" · "+fmt(e.largeur_m)+" m de large":"")+(e.hauteur_m?" · "+fmt(e.hauteur_m)+" m de haut":"");
const metres=v=>v?fmt(v)+" m":"—";

// Plan à l'échelle : 1 carré = 1 mètre. Rectangle réel d'un emplacement, en mètres depuis le coin haut gauche.
// Sans longueur ni largeur saisies, l'ancienne taille en cases sert de taille en mètres.
export const vertical=e=>e.orientation?e.orientation==="V":(e.hauteur||1)>(e.largeur||1);
export function footprint(e){
  const L=Number(e.longueur_m)||0,l=Number(e.largeur_m)||0,x=e.x_m??e.pos_x,y=e.y_m??e.pos_y;
  const [w,h]=L&&l?(vertical(e)?[l,L]:[L,l]):[e.largeur||1,e.hauteur||1];
  return {x:x==null?null:Number(x),y:y==null?null:Number(y),w,h};
}
export function fits(list,cols,rows,{x,y,w,h},exceptId){
  const t=.005; // tolérance : deux racks dos à dos se touchent sans se chevaucher
  if(x<0||y<0||x+w>cols+t||y+h>rows+t)return false;
  return !list.some(e=>{if(e.id===exceptId)return false;const f=footprint(e);
    return f.x!=null&&f.y!=null&&x<f.x+f.w-t&&f.x<x+w-t&&y<f.y+f.h-t&&f.y<y+h-t;});
}

export function StockPlan({api,ctx,reloadCtx,openPiece,focus}){
  const mags=ctx.magasins.filter(m=>m.statut==="Actif"&&(ctx.admin||ctx.mes_magasins.includes(m.id)));
  const first=focus?.magasin_id||ctx.mes_magasins.find(id=>mags.some(m=>m.id===id))||mags[0]?.id||"";
  const [magId,setMagId]=useState(first),[plan,setPlan]=useState(null),[err,setErr]=useState(""),[msg,setMsg]=useState(null);
  const [sel,setSel]=useState(focus?.emplacement_id||null),[edit,setEdit]=useState(false),[placing,setPlacing]=useState(null),[form,setForm]=useState(null);
  const sansLim=usePager(plan?.sans_emplacement,{size:5}); // colonne étroite : 5 par page
  const [q,setQ]=useState(focus?.reference||""),[hits,setHits]=useState([]),[mark,setMark]=useState(new Set(focus?.emplacement_id?[focus.emplacement_id]:[]));
  const canCreate=ctx.droits.stock_magasins.create,canEdit=ctx.droits.stock_magasins.edit;
  const load=()=>{if(!magId)return;setErr("");api("/api/stock/plan/"+magId).then(setPlan).catch(e=>setErr(e.message));};
  useEffect(()=>{setPlan(null);load();},[magId]);useMouvement(()=>load());
  // Recherche d'une pièce : emplacements où elle se trouve, tous magasins confondus.
  const timer=useRef();
  useEffect(()=>{clearTimeout(timer.current);if(q.trim().length<2){setHits([]);return;}
    timer.current=setTimeout(()=>api("/api/stock/localiser?q="+encodeURIComponent(q.trim())).then(setHits).catch(()=>setHits([])),250);},[q]);
  useEffect(()=>{const ids=new Set();for(const h of hits)for(const l of h.lieux)if(l.magasin_id===Number(magId)&&l.emplacement_id)ids.add(l.emplacement_id);
    if(q.trim().length>=2)setMark(ids);},[hits,magId]);
  // Plein écran : vue agrandie par-dessus l'app, plus le vrai plein écran du navigateur quand il existe (absent sur iPhone).
  const [full,setFull]=useState(false);
  const openFull=()=>{setFull(true);document.documentElement.requestFullscreen?.({navigationUI:"hide"})
    // L'app installée est bloquée en portrait : en plein écran, le téléphone peut aussi être tourné.
    .then(()=>screen.orientation?.lock?.("any")).catch(()=>{});};
  const closeFull=()=>{setFull(false);try{screen.orientation?.unlock?.();}catch{/* non géré */}if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});};
  const goTo=l=>{if(l.magasin_id!==Number(magId))setMagId(l.magasin_id);setSel(l.emplacement_id);if(l.emplacement_id)setMark(new Set([l.emplacement_id]));};

  if(!mags.length)return <section className="stk-panel"><div className="stk-empty"><MapPin/>Aucun magasin actif. Créez d'abord un magasin dans Configuration › Magasins.</div></section>;
  const all=plan?[...plan.emplacements,...plan.non_places]:[];
  const cur=all.find(e=>e.id===sel);
  const cols=plan?.magasin.colonnes||12,rows=plan?.magasin.lignes||8;
  const clickCell=async(x,y)=>{
    if(placing){const e=placing;if(!fits(plan.emplacements,cols,rows,{...footprint(e),x,y},e.id))return setMsg({err:"L'emplacement ne tient pas ici : il dépasse du plan ou chevauche un autre emplacement."});
      try{await api("/api/stock/emplacements/"+e.id,{method:"PUT",body:JSON.stringify({x_m:x,y_m:y})});setPlacing(null);setSel(e.id);setMsg({ok:e.code+" placé sur le plan."});load();reloadCtx();}catch(er){setMsg({err:er.message});}
      return;}
    if(edit&&canCreate)setForm({code:"",nom:"",type:"Rayonnage",orientation:"H",x_m:x,y_m:y});
  };
  const state=e=>!e.pieces.length?"vide":e.alerte?"alerte":"plein";
  const pc=(v,n)=>(v/n*100)+"%",dense=cols>=16;
  // Dans la page, le plan prend toute la largeur (carrés de 26 px au moins, sinon défilement).
  const inlineStyle={width:"100%",minWidth:cols*26+"px",maxWidth:cols*90+"px",aspectRatio:cols+" / "+rows};
  // Dessin du plan : le même dans la page et en plein écran (seule la taille des carrés change).
  const grid=(style=inlineStyle)=><div className={"stk-grid"+(edit||placing?" editing":"")} style={{...style,backgroundSize:`${100/cols}% ${100/rows}%`}} role="grid" aria-label={"Plan du magasin "+plan.magasin.code}>
    {(edit||placing)&&Array.from({length:cols*rows},(_,i)=>{const x=i%cols,y=Math.floor(i/cols);
      return <button type="button" key={"c"+i} className="stk-cell" style={{left:pc(x,cols),top:pc(y,rows),width:pc(1,cols),height:pc(1,rows)}} aria-label={"Case "+(x+1)+", "+(y+1)} onClick={()=>clickCell(x,y)}/>;})}
    {plan.emplacements.map(e=>{const f=footprint(e);return <button type="button" key={e.id} className={["stk-place",TYPE_TONE[e.type]||"t1",state(e),sel===e.id?"sel":"",mark.has(e.id)?"hit":"",e.actif===false?"off":"",f.h>=1.6*f.w&&f.w<=1.6?"vert":"",dense?"dense":"",sol(e)&&measures(e)?"dims":""].join(" ")}
      style={{left:pc(f.x,cols),top:pc(f.y,rows),width:pc(f.w,cols),height:pc(f.h,rows),...(e.couleur?{"--place":e.couleur}:{})}}
      onClick={()=>setSel(e.id)} title={e.code+(e.nom?" — "+e.nom:"")+" · "+e.pieces.length+" pièce(s)"+measuresLong(e)}>
      <span className="stk-placeCode">{e.code}</span>{f.h>1||f.w>1?<small>{e.pieces.length?e.pieces.length+" réf.":"vide"}</small>:null}
      {sol(e)&&<small className="stk-placeMes">{sol(e)}</small>}
      {measures(e)&&<small className="stk-placeMes">{measures(e)}</small>}
      {e.pieces.length>0&&<em>{e.pieces.length}</em>}</button>;})}
  </div>;
  const card=()=><PlaceCard e={cur} edit={edit&&canEdit} openPiece={openPiece} onClose={()=>setSel(null)} onEdit={()=>setForm(cur)} onMove={()=>{setPlacing(cur);}} onRemove={async()=>{
            try{await api("/api/stock/emplacements/"+cur.id,{method:"PUT",body:JSON.stringify({x_m:null,y_m:null})});setMsg({ok:cur.code+" retiré du plan (l'emplacement et son stock sont conservés)."});load();}catch(er){setMsg({err:er.message});}}}
            onDelete={async()=>{
              if(!window.confirm("Supprimer l'emplacement "+cur.code+" ? Il sera aussi retiré des pièces qui y sont rangées."))return;
              try{const r=await api("/api/stock/emplacements/"+cur.id,{method:"DELETE"});setSel(null);
                setMsg({ok:"Emplacement "+r.code+" supprimé"+(r.pieces?" et retiré de "+r.pieces+" pièce(s).":".")});load();reloadCtx();}catch(er){setMsg({err:er.message});}}}/>;
  const legend=<div className="stk-legend"><span className="stk-echelle"><i/>1 carré = 1 mètre</span><span><i className="vide"/>Vide</span><span><i className="plein"/>En stock</span><span><i className="alerte"/>Sous le minimum</span><span><i className="hit"/>Pièce recherchée</span></div>;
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
          <strong>{plan.magasin.code}</strong><span>{cols+" × "+rows+" m · "+plan.emplacements.length+" emplacement(s) sur le plan"}</span>
          <button type="button" className="stk-ghost stk-planExpand" onClick={openFull}><Maximize2/> Agrandir</button>
          {edit&&canEdit&&<PlanSize api={api} plan={plan} onDone={()=>{load();reloadCtx();}} onError={m=>setMsg({err:m})}/>}
        </div>
        {placing&&<div className="stk-planHint"><Move/> Cliquez sur une case libre pour placer <b>{placing.code}</b> ({fmt(footprint(placing).w)} × {fmt(footprint(placing).h)} m). <button type="button" className="stk-mini" onClick={()=>setPlacing(null)}>Annuler</button></div>}
        {edit&&!placing&&canCreate&&<div className="stk-planHint"><Plus/> Cliquez sur une case libre pour créer un emplacement à cet endroit.</div>}
        <div className="stk-gridScroll">
          {grid()}
        </div>
        {legend}
      </div>
      <aside className="stk-planSide">
        {cur?card()
          :<div className="stk-planInfo"><Grid3x3/><p>Cliquez sur un emplacement pour voir les pièces qu'il contient.</p></div>}
        {plan.non_places.length>0&&<div className="stk-planList"><h4>Emplacements hors plan ({plan.non_places.length})</h4>
          {plan.non_places.map(e=><div key={e.id} className={"stk-planItem"+(sel===e.id?" sel":"")}><button type="button" className="stk-link" onClick={()=>setSel(e.id)}><strong>{e.code}</strong> {e.nom}<small>{e.pieces.length} pièce(s)</small></button>
            {canEdit&&<button type="button" className="stk-mini" onClick={()=>{setEdit(true);setPlacing(e);}}><Move/> Placer</button>}</div>)}</div>}
        {plan.sans_emplacement.length>0&&<div className="stk-planList"><h4>Rangées sans emplacement ({plan.sans_emplacement.length})</h4>
          {sansLim.visible.map(p=><button key={p.piece_id} type="button" className="stk-planItem stk-link" onClick={()=>openPiece(p.piece_id)}><strong>{p.reference}</strong> {p.designation}<small>{fmt(p.physique)} {p.unite}</small></button>)}<Pager state={sansLim} unit="pièce(s)"/></div>}
      </aside>
    </div>}
    {full&&plan&&<PlanFullscreen title={plan.magasin.code+" — "+plan.magasin.nom} cols={cols} rows={rows} grid={grid} legend={legend} onClose={closeFull}>
      {cur&&card()}</PlanFullscreen>}
    {form&&<PlaceForm api={api} magasin={plan.magasin} list={plan.emplacements} initial={form} onClose={()=>setForm(null)} onDone={(t,id)=>{setForm(null);setMsg({ok:t});if(id)setSel(id);load();reloadCtx();}}/>}
  </section>;
}

// Plan en plein écran : tout le plan tient dans l'écran à l'ouverture, puis zoom (boutons, pincement) et défilement.
const ZOOM_MAX=6,PAD=6;
function PlanFullscreen({title,cols,rows,grid,legend,onClose,children}){
  const box=useRef(null),keep=useRef(null),zoomRef=useRef(1);
  const [size,setSize]=useState(null),[zoom,setZoom]=useState(1);
  zoomRef.current=zoom;
  useLayoutEffect(()=>{const el=box.current,m=()=>setSize({w:el.offsetWidth,h:el.offsetHeight});m();
    const ro=new ResizeObserver(m);ro.observe(el);return ()=>ro.disconnect();},[]);
  // Le point (px, py) de la vue reste au même endroit pendant le zoom.
  const zoomTo=(z,px,py)=>{const el=box.current,next=Math.min(ZOOM_MAX,Math.max(1,z));if(!el||next===zoomRef.current)return;
    const x=px??el.clientWidth/2,y=py??el.clientHeight/2;
    keep.current={x,y,fx:(el.scrollLeft+x)/el.scrollWidth,fy:(el.scrollTop+y)/el.scrollHeight};setZoom(next);};
  useLayoutEffect(()=>{const el=box.current,k=keep.current;if(!el||!k)return;keep.current=null;
    el.scrollLeft=k.fx*el.scrollWidth-k.x;el.scrollTop=k.fy*el.scrollHeight-k.y;},[zoom]);
  useEffect(()=>{
    document.body.classList.add("stk-planFullOpen");
    const el=box.current;let start=null;
    const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
    const down=e=>{if(e.touches.length===2)start={d:dist(e.touches),z:zoomRef.current};};
    const move=e=>{if(e.touches.length!==2||!start)return;e.preventDefault();const r=el.getBoundingClientRect(),t=e.touches;
      zoomTo(start.z*dist(t)/start.d,(t[0].clientX+t[1].clientX)/2-r.left,(t[0].clientY+t[1].clientY)/2-r.top);};
    const up=e=>{if(e.touches.length<2)start=null;};
    el.addEventListener("touchstart",down,{passive:true});el.addEventListener("touchmove",move,{passive:false});el.addEventListener("touchend",up);el.addEventListener("touchcancel",up);
    // Quitter le plein écran du navigateur (Échap, bouton Retour d'Android) ferme aussi la vue.
    const fs=()=>{if(!document.fullscreenElement)onClose();};
    const key=e=>{if(e.key==="Escape"&&!document.querySelector(".modalBack"))onClose();};
    document.addEventListener("fullscreenchange",fs);document.addEventListener("keydown",key);
    return ()=>{document.body.classList.remove("stk-planFullOpen");document.removeEventListener("fullscreenchange",fs);document.removeEventListener("keydown",key);
      el.removeEventListener("touchstart",down);el.removeEventListener("touchmove",move);el.removeEventListener("touchend",up);el.removeEventListener("touchcancel",up);};
  },[]);
  const fit=size?Math.max(4,Math.min((size.w-2*PAD)/cols,(size.h-2*PAD)/rows)):0,c=Math.floor(fit*zoom*100)/100;
  return createPortal(<div className="stk stk-planFull" role="dialog" aria-modal="true" aria-label="Plan en plein écran">
    <header><strong>{title}</strong>
      <div className="stk-planZoom"><button type="button" className="stk-icon" aria-label="Zoom arrière" disabled={zoom<=1} onClick={()=>zoomTo(zoom/1.5)}><ZoomOut/></button>
        <button type="button" className="stk-mini" aria-label="Ajuster à l'écran" title="Ajuster à l'écran" onClick={()=>zoomTo(1)}>{Math.round(zoom*100)} %</button>
        <button type="button" className="stk-icon" aria-label="Zoom avant" disabled={zoom>=ZOOM_MAX} onClick={()=>zoomTo(zoom*1.5)}><ZoomIn/></button></div>
      <button type="button" className="stk-ghost" onClick={onClose} aria-label="Quitter le plein écran"><Minimize2/> <span>Quitter</span></button></header>
    <div className={"stk-planFullScroll"+(c<26?" tiny":"")} ref={box}>{size&&grid({width:cols*c+"px",height:rows*c+"px","--plan-fs":Math.min(16,Math.max(6,c*.37))+"px"})}</div>
    <footer>{legend}</footer>
    {children&&<div className="stk-planFullCard">{children}</div>}
  </div>,document.getElementById("root")||document.body); // dans #root : la traduction FR/EN n'observe que cet élément
}

function PlaceCard({e,edit,openPiece,onClose,onEdit,onMove,onRemove,onDelete}){
  return <div className="stk-placeCard">
    <header><span className="stk-code">{e.code}</span><span className="stk-badge muted">{e.type||"Rayonnage"}</span>{e.actif===false&&<span className="stk-badge muted">Inactif</span>}
      <button type="button" className="stk-icon" aria-label="Fermer" onClick={onClose}><X/></button></header>
    {e.nom&&<p>{e.nom}</p>}
    <div className="stk-kpiRow small"><div><span>Références</span><strong>{e.pieces.length}</strong></div><div><span>Quantité</span><strong>{fmt(e.physique)}</strong></div>
      <div><span>Étagères</span><strong>{e.nb_etageres||"—"}</strong></div>
      <div><span>Longueur</span><strong>{metres(e.longueur_m)}</strong></div><div><span>Largeur</span><strong>{metres(e.largeur_m)}</strong></div><div><span>Hauteur</span><strong>{metres(e.hauteur_m)}</strong></div></div>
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
    const out=plan.emplacements.find(e=>{const f=footprint(e);return f.x+f.w>c+.005||f.y+f.h>r+.005;});
    if(out)return onError("Le plan est trop petit pour l'emplacement "+out.code+". Déplacez-le avant de réduire la grille.");
    try{await api("/api/stock/magasins/"+plan.magasin.id+"/plan",{method:"PUT",body:JSON.stringify({colonnes:c,lignes:r})});onDone();}catch(e){onError(e.message);}};
  const changed=c!==plan.magasin.colonnes||r!==plan.magasin.lignes;
  return <div className="stk-planSize"><label>Longueur (m)<input type="number" min="2" max="40" value={c} onChange={e=>setC(Number(e.target.value)||2)}/></label>
    <label>Largeur (m)<input type="number" min="2" max="40" value={r} onChange={e=>setR(Number(e.target.value)||2)}/></label>
    {changed&&<button type="button" className="stk-mini" onClick={save}>Appliquer</button>}</div>;
}

function PlaceForm({api,magasin,list,initial,onClose,onDone}){
  // Emplacement sans mesures : sa taille actuelle sur le plan est proposée.
  const [d,setD]=useState(()=>{const f=footprint(initial),neuf=!initial.id;
    return {...initial,x_m:f.x,y_m:f.y,orientation:vertical(initial)?"V":"H",longueur_m:initial.longueur_m??(neuf?"":Math.max(f.w,f.h)),largeur_m:initial.largeur_m??(neuf?"":Math.min(f.w,f.h))};}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
  const submit=async()=>{setBusy(true);setErr("");try{
    const place=d.x_m!=null;
    if(place&&!fits(list,magasin.colonnes,magasin.lignes,footprint({...d,x_m:Number(d.x_m)||0,y_m:Number(d.y_m)||0}),d.id))throw new Error("Avec cette taille ou cette position, l'emplacement dépasse du plan ou chevauche un autre emplacement.");
    const body={nom:d.nom,type:d.type,couleur:d.couleur||null,longueur_m:d.longueur_m,largeur_m:d.largeur_m,hauteur_m:d.hauteur_m??null,nb_etageres:d.nb_etageres??null,orientation:d.orientation,x_m:place?Number(d.x_m)||0:null,y_m:place?Number(d.y_m)||0:null,actif:d.actif!==false};
    const out=d.id?await api("/api/stock/emplacements/"+d.id,{method:"PUT",body:JSON.stringify(body)})
      :await api("/api/stock/magasins/"+magasin.id+"/emplacements",{method:"POST",body:JSON.stringify({...body,code:d.code})});
    onDone(d.id?"Emplacement "+d.code+" modifié.":"Emplacement "+String(d.code).toUpperCase()+" créé dans "+magasin.code+".",out?.id);}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Emplacement "+d.code:"Nouvel emplacement — "+magasin.code} onClose={onClose} onSubmit={submit} busy={busy}>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      <Field label="Code"><input value={d.code||""} disabled={Boolean(d.id)} onChange={e=>set("code",e.target.value.toUpperCase())} required maxLength={40} placeholder="ex. A-01"/></Field>
      <Field label="Type"><select value={d.type||"Rayonnage"} onChange={e=>set("type",e.target.value)}>{PLACE_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
      <Field label="Description" full><input value={d.nom||""} onChange={e=>set("nom",e.target.value)} maxLength={120} placeholder="Allée A, étagère 1, niveau 3"/></Field>
      <Field label="Longueur réelle (m)"><input type="number" min="0.01" max="100" step="0.01" inputMode="decimal" required value={d.longueur_m??""} onChange={e=>set("longueur_m",e.target.value)} placeholder="ex. 7"/></Field>
      <Field label="Largeur réelle (m)"><input type="number" min="0.01" max="100" step="0.01" inputMode="decimal" required value={d.largeur_m??""} onChange={e=>set("largeur_m",e.target.value)} placeholder="ex. 0,6"/></Field>
      <Field label="Hauteur réelle (m)"><input type="number" min="0.01" max="30" step="0.01" inputMode="decimal" value={d.hauteur_m??""} onChange={e=>set("hauteur_m",e.target.value)} placeholder="ex. 2,4"/></Field>
      <Field label="Nombre d'étagères"><input type="number" min="1" max="50" step="1" inputMode="numeric" value={d.nb_etageres??""} onChange={e=>set("nb_etageres",e.target.value)} placeholder="ex. 6"/></Field>
      <Field label="Sens de la longueur sur le plan"><select value={d.orientation} onChange={e=>set("orientation",e.target.value)}><option value="H">Horizontal</option><option value="V">Vertical</option></select></Field>
      {d.x_m!=null&&<><Field label="Position depuis la gauche (m)"><input type="number" min="0" max="40" step="0.01" inputMode="decimal" required value={d.x_m} onChange={e=>set("x_m",e.target.value)}/></Field>
      <Field label="Position depuis le haut (m)"><input type="number" min="0" max="40" step="0.01" inputMode="decimal" required value={d.y_m} onChange={e=>set("y_m",e.target.value)}/></Field></>}
      <Field label="Couleur (facultatif)"><div className="stk-inline"><input type="color" value={d.couleur||"#2f6f8f"} onChange={e=>set("couleur",e.target.value)}/>{d.couleur&&<button type="button" className="stk-mini" onClick={()=>set("couleur","")}>Par défaut</button>}</div></Field>
      {d.id&&<label className="stk-check"><input type="checkbox" checked={d.actif!==false} onChange={e=>set("actif",e.target.checked)}/> Emplacement actif</label>}
    </div>
  </Modal>;
}
