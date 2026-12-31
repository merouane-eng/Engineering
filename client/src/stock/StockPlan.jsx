// Emplacements et plan des magasins (2D et 3D) : création, déplacement à la souris, duplication, contenu de chaque
// emplacement, étage et travée des pièces, recherche d'une pièce avec mise en évidence de son emplacement.
import React,{Suspense,lazy,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Search,Plus,MapPin,Pencil,Move,X,Grid3x3,PackageSearch,Package,LocateFixed,EyeOff,Trash2,Maximize2,Minimize2,ZoomIn,ZoomOut,Copy,Box,Undo2,Layers,MousePointerClick} from "lucide-react";
import {fmt,Modal,Notice,Field,ExcelTools,useMouvement} from "./stockShared.jsx";
import {usePager,Pager} from "../table/Pager.jsx";
import {footprint,fits,snap,vertical,etages,travees,positionConnue} from "./planGeometry.js";
const Plan3D=lazy(()=>import("./Plan3D.jsx"));

export const PLACE_TYPES=["Rayonnage","Armoire","Étagère","Bac","Zone au sol","Palette","Tiroir"];
const TYPE_TONE={"Rayonnage":"t1","Armoire":"t2","Étagère":"t3","Bac":"t4","Zone au sol":"t5","Palette":"t6","Tiroir":"t7"};

// Dimensions réelles (facultatives) : « 7 × 0,6 m » puis « 6 ét. · H 2,4 m » sur le plan, en toutes lettres dans l'infobulle.
const sol=e=>e.longueur_m&&e.largeur_m?fmt(e.longueur_m)+" × "+fmt(e.largeur_m)+" m":e.longueur_m?"L "+fmt(e.longueur_m)+" m":e.largeur_m?"l "+fmt(e.largeur_m)+" m":"";
const measures=e=>[e.nb_etageres?e.nb_etageres+" ét.":"",e.hauteur_m?"H "+fmt(e.hauteur_m)+" m":""].filter(Boolean).join(" · ");
const measuresLong=e=>(e.nb_etageres?" · "+e.nb_etageres+" étagère(s)":"")+(e.longueur_m?" · "+fmt(e.longueur_m)+" m de long":"")+(e.largeur_m?" · "+fmt(e.largeur_m)+" m de large":"")+(e.hauteur_m?" · "+fmt(e.hauteur_m)+" m de haut":"");
const metres=v=>v?fmt(v)+" m":"—";

export function StockPlan({api,ctx,reloadCtx,openPiece,focus}){
  const mags=ctx.magasins.filter(m=>m.statut==="Actif"&&(ctx.admin||ctx.mes_magasins.includes(m.id)));
  const first=focus?.magasin_id||ctx.mes_magasins.find(id=>mags.some(m=>m.id===id))||mags[0]?.id||"";
  const [magId,setMagId]=useState(first),[plan,setPlan]=useState(null),[err,setErr]=useState(""),[msg,setMsg]=useState(null);
  const [sel,setSel]=useState(focus?.emplacement_id||null),[edit,setEdit]=useState(false),[placing,setPlacing]=useState(null),[form,setForm]=useState(null);
  const sansLim=usePager(plan?.sans_emplacement,{size:5}); // colonne étroite : 5 par page
  const [q,setQ]=useState(focus?.reference||""),[hits,setHits]=useState([]),[mark,setMark]=useState(new Set(focus?.emplacement_id?[focus.emplacement_id]:[]));
  const canCreate=ctx.droits.stock_magasins.create,canEdit=ctx.droits.stock_magasins.edit;
  const [vue,setVue]=useState("2d"),[drag,setDrag]=useState(null),[ghost,setGhost]=useState(null),[annul,setAnnul]=useState(null),[ranger,setRanger]=useState(null),[part,setPart]=useState(null);
  const geste=useRef(null),couche=useRef(null);
  const load=()=>{if(!magId)return;setErr("");api("/api/stock/plan/"+magId).then(setPlan).catch(e=>setErr(e.message));};
  useEffect(()=>{setPlan(null);load();},[magId]);useMouvement(()=>load());
  // Recherche d'une pièce : emplacements où elle se trouve, tous magasins confondus.
  const timer=useRef();
  useEffect(()=>{clearTimeout(timer.current);if(q.trim().length<2){setHits([]);return;}
    timer.current=setTimeout(()=>api("/api/stock/localiser?q="+encodeURIComponent(q.trim())).then(setHits).catch(()=>setHits([])),250);},[q]);
  useEffect(()=>{const ids=new Set();for(const h of hits)for(const l of h.lieux)if(l.magasin_id===Number(magId)&&l.emplacement_id)ids.add(l.emplacement_id);
    if(q.trim().length>=2)setMark(ids);},[hits,magId]);
  const found=useMemo(()=>new Set(q.trim().length>=2?hits.map(h=>h.piece_id):[]),[hits,q]);
  // Plein écran : vue agrandie par-dessus l'app, plus le vrai plein écran du navigateur quand il existe (absent sur iPhone).
  const [full,setFull]=useState(false);
  const openFull=()=>{setFull(true);document.documentElement.requestFullscreen?.({navigationUI:"hide"})
    // L'app installée est bloquée en portrait : en plein écran, le téléphone peut aussi être tourné.
    .then(()=>screen.orientation?.lock?.("any")).catch(()=>{});};
  const closeFull=()=>{setFull(false);try{screen.orientation?.unlock?.();}catch{/* non géré */}if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});};
  const goTo=l=>{if(l.magasin_id!==Number(magId))setMagId(l.magasin_id);setSel(l.emplacement_id);if(l.emplacement_id)setMark(new Set([l.emplacement_id]));};

  const clicBloque=useRef(false),enCours=useRef(false);enCours.current=Boolean(placing||drag);
  useEffect(()=>{if(placing)couche.current?.focus({preventScroll:true});},[placing]);
  // Échap annule d'abord le déplacement en cours, sans fermer le plein écran.
  useEffect(()=>{const k=ev=>{if(ev.key!=="Escape"||!enCours.current||document.querySelector(".modalBack"))return;ev.stopPropagation();geste.current=null;setDrag(null);setPlacing(null);setGhost(null);};
    document.addEventListener("keydown",k,true);return ()=>document.removeEventListener("keydown",k,true);},[]);

  if(!mags.length)return <section className="stk-panel"><div className="stk-empty"><MapPin/>Aucun magasin actif. Créez d'abord un magasin dans Configuration › Magasins.</div></section>;
  const all=plan?[...plan.emplacements,...plan.non_places]:[];
  const cur=all.find(e=>e.id===sel);
  const cols=plan?.magasin.colonnes||12,rows=plan?.magasin.lignes||8;
  const choisir=(e,p=null)=>{setSel(e?.id||null);setPart(p?.piece_id||null);};
  const terminer=()=>{setPlacing(null);setGhost(null);setDrag(null);setAnnul(null);};
  const basculerEdition=()=>{setEdit(!edit);terminer();setVue("2d");}; // le plan se modifie en 2D
  const changerVue=v=>{setVue(v);if(v==="3d"){setEdit(false);terminer();}};
  const HORS="L'emplacement ne tient pas ici : il dépasse du plan ou chevauche un autre emplacement.";
  // Enregistre une position en mètres ; l'écran bouge tout de suite, puis la base confirme.
  const poser=async(e,x,y,texte)=>{
    setPlan(p=>{const n={...e,x_m:x,y_m:y,pos_x:Math.floor(x),pos_y:Math.floor(y),pieces:e.pieces||[],physique:e.physique||0};
      return {...p,emplacements:[...p.emplacements.filter(o=>o.id!==e.id),n],non_places:p.non_places.filter(o=>o.id!==e.id)};});
    try{await api("/api/stock/emplacements/"+e.id,{method:"PUT",body:JSON.stringify({x_m:x,y_m:y})});setSel(e.id);setMsg({ok:e.code+texte});load();reloadCtx();return true;}
    catch(er){setMsg({err:er.message});load();return false;}};
  const placer=async g=>{if(!placing||!g)return;if(!g.ok)return setMsg({err:HORS});const e=placing;setPlacing(null);setGhost(null);await poser(e,g.x,g.y," placé sur le plan.");};
  const essai=(e,x,y)=>{const g=snap(plan.emplacements,cols,rows,{...footprint(e),x,y},e.id);return {...g,ok:fits(plan.emplacements,cols,rows,g,e.id)};};
  // Position de la souris sur le plan, en mètres.
  const enMetres=(ev,el)=>{const b=el.getBoundingClientRect();return {x:(ev.clientX-b.left)/b.width*cols,y:(ev.clientY-b.top)/b.height*rows};};
  const viser=ev=>{const m=enMetres(ev,ev.currentTarget),f=footprint(placing);const g=essai(placing,m.x-f.w/2,m.y-f.h/2);setGhost(g);return g;};
  const toucheFantome=ev=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[ev.key],f=footprint(placing);
    if(ev.key==="Enter"&&ghost){ev.preventDefault();placer(ghost);}
    if(d){ev.preventDefault();const k=ev.shiftKey?1:.2,g=ghost||{x:cols/2-f.w/2,y:rows/2-f.h/2};setGhost(essai(placing,g.x+d[0]*k,g.y+d[1]*k));}};
  // Déplacement à la souris (ou au doigt) d'un emplacement déjà sur le plan, en mode modification.
  const prise=(ev,e)=>{if(!edit||!canEdit||placing||ev.button!==0)return;const el=ev.currentTarget.parentElement;
    geste.current={e,el,depart:enMetres(ev,el),px:ev.clientX,py:ev.clientY,bouge:false,cible:null};ev.currentTarget.setPointerCapture(ev.pointerId);};
  const tire=ev=>{const g=geste.current;if(!g)return;
    if(!g.bouge){if(Math.hypot(ev.clientX-g.px,ev.clientY-g.py)<5)return;g.bouge=true;setSel(g.e.id);}
    const m=enMetres(ev,g.el),f=footprint(g.e);g.cible=essai(g.e,f.x+m.x-g.depart.x,f.y+m.y-g.depart.y);setDrag({id:g.e.id,...g.cible});};
  const lache=async()=>{const g=geste.current;geste.current=null;if(!g?.bouge)return;setDrag(null);
    const f=footprint(g.e),c=g.cible;clicBloque.current=true;setTimeout(()=>{clicBloque.current=false;},60);
    if(!c||c.x===f.x&&c.y===f.y)return;if(!c.ok)return setMsg({err:HORS});
    if(await poser(g.e,c.x,c.y," déplacé."))setAnnul({e:g.e,x:f.x,y:f.y});};
  const abandon=()=>{geste.current=null;setDrag(null);};
  const annuler=async()=>{const a=annul,e=plan.emplacements.find(x=>x.id===a.e.id);setAnnul(null);if(!e)return;
    if(!fits(plan.emplacements,cols,rows,{...footprint(e),x:a.x,y:a.y},e.id))return setMsg({err:HORS});await poser(e,a.x,a.y," remis à sa place.");};
  const dupliquer=e=>{terminer();setForm({...e,id:null,code:"",x_m:null,y_m:null,pos_x:null,pos_y:null,actif:true,copie:e.code});};
  const state=e=>!e.pieces.length?"vide":e.alerte?"alerte":"plein";
  const pc=(v,n)=>(v/n*100)+"%",dense=cols>=16;
  const pas=Math.max(cols,rows)>14?2:1; // un chiffre tous les 2 m sur les grands plans
  // Dans la page, le plan prend toute la largeur (carrés de 26 px au moins, sinon défilement).
  const inlineStyle={width:"100%",minWidth:cols*26+"px",maxWidth:cols*90+"px",aspectRatio:cols+" / "+rows};
  const boite=f=>({left:pc(f.x,cols),top:pc(f.y,rows),width:pc(f.w,cols),height:pc(f.h,rows)});
  const bulle=g=><span className={"stk-coord"+(g.ok?"":" bad")+(g.y<1.2?" bas":"")}>{fmt(g.x)+" m → · "+fmt(g.y)+" m ↓"}</span>;
  // Dessin du plan : le même dans la page et en plein écran (seule la taille des carrés change).
  const grid=(style=inlineStyle)=><div className="stk-sheet"><div className={"stk-grid"+(edit||placing?" editing":"")+(drag?" dragging":"")} style={{...style,"--m":100/cols+"% "+100/rows+"%","--m5":500/cols+"% "+500/rows+"%"}} role="group" aria-label={"Plan du magasin "+plan.magasin.code}>
    <div className="stk-ruler x" aria-hidden="true">{Array.from({length:Math.floor(cols/pas)+1},(_,i)=><i key={i} style={{left:pc(i*pas,cols)}}>{i*pas}</i>)}</div>
    <div className="stk-ruler y" aria-hidden="true">{Array.from({length:Math.floor(rows/pas)+1},(_,i)=><i key={i} style={{top:pc(i*pas,rows)}}>{i*pas}</i>)}</div>
    {edit&&canCreate&&!placing&&Array.from({length:cols*rows},(_,i)=>{const x=i%cols,y=Math.floor(i/cols);
      return <button type="button" key={"c"+i} className="stk-cell" style={boite({x,y,w:1,h:1})} aria-label={"Case "+(x+1)+", "+(y+1)} onClick={()=>setForm({code:"",nom:"",type:"Rayonnage",orientation:"H",x_m:x,y_m:y})}/>;})}
    {plan.emplacements.map(e=>{const bouge=drag?.id===e.id,f=bouge?drag:footprint(e),V=f.h>=1.6*f.w&&f.w<=1.6,T=travees(e);
      return <button type="button" key={e.id} className={["stk-place",TYPE_TONE[e.type]||"t1",state(e),sel===e.id?"sel":"",mark.has(e.id)?"hit":"",e.actif===false?"off":"",V?"vert":"",dense?"dense":"",sol(e)&&measures(e)?"dims":"",e.type==="Zone au sol"?"zone":"",T>1?"bays":"",bouge?"drag":"",bouge&&!f.ok?"bad":""].join(" ")}
      style={{...boite(f),"--bays":T,...(e.couleur?{"--place":e.couleur}:{})}} onPointerDown={ev=>prise(ev,e)} onPointerMove={tire} onPointerUp={lache} onPointerCancel={abandon}
      onClick={()=>{if(!clicBloque.current)choisir(e);}} title={bouge?undefined:e.code+(e.nom?" — "+e.nom:"")+" · "+e.pieces.length+" pièce(s)"+measuresLong(e)}>
      <span className="stk-placeCode" data-i18n-skip>{e.code}</span>{f.h>1||f.w>1?<small>{e.pieces.length?e.pieces.length+" réf.":"vide"}</small>:null}
      {sol(e)&&<small className="stk-placeMes">{sol(e)}</small>}
      {measures(e)&&<small className="stk-placeMes">{measures(e)}</small>}
      {e.pieces.length>0&&<em>{e.pieces.length}</em>}</button>;})}
    {drag&&<div className="stk-coordAt" style={boite(drag)}>{bulle(drag)}</div>}
    {placing&&<div className="stk-ghostLayer" ref={couche} tabIndex={0} role="application" aria-label="Choisir la position sur le plan" onPointerMove={viser} onPointerDown={ev=>{viser(ev);}} onClick={ev=>placer(viser(ev))} onPointerLeave={()=>setGhost(null)} onKeyDown={toucheFantome}>
      {ghost&&<div className={"stk-ghost3 "+(TYPE_TONE[placing.type]||"t1")+(ghost.ok?"":" bad")} style={{...boite(ghost),...(placing.couleur?{"--place":placing.couleur}:{})}}><b data-i18n-skip>{placing.code}</b>{bulle(ghost)}</div>}</div>}
  </div></div>;
  const vue3d=()=><Suspense fallback={<div className="stk-3d"><div className="stk-skel tall"/></div>}><Plan3D plan={plan} sel={sel} mark={mark} found={found} part={part} onSelect={choisir}/></Suspense>;
  const vues=<div className="stk-vues" role="group" aria-label="Vue du plan">{[["2d","2D",Grid3x3],["3d","3D",Box]].map(([k,t,I])=><button type="button" key={k} aria-pressed={vue===k} className={vue===k?"on":""} onClick={()=>changerVue(k)}><I/> {t}</button>)}</div>;
  const aide=placing?<div className="stk-planHint"><MousePointerClick/> <span>Cliquez à l'endroit voulu pour placer</span> <b data-i18n-skip>{placing.code}</b> ({fmt(footprint(placing).w)} × {fmt(footprint(placing).h)} m). <button type="button" className="stk-mini" onClick={()=>{setPlacing(null);setGhost(null);}}>Annuler</button></div>
    :edit?<div className="stk-planHint"><Move/> <span>{canEdit?"Glissez un emplacement avec la souris pour le déplacer.":""}{canEdit&&canCreate?" ":""}{canCreate?"Cliquez sur une case libre pour en créer un.":""}</span>
      {annul&&<button type="button" className="stk-mini" onClick={annuler}><Undo2/> <span>Annuler le déplacement de</span> <b data-i18n-skip>{annul.e.code}</b></button>}</div>:null;
  const card=()=><PlaceCard key={cur.id} e={cur} edit={edit&&canEdit} canRanger={canEdit} canCreate={canCreate} part={part} libres={plan.sans_emplacement} openPiece={openPiece} onClose={()=>choisir(null)} onEdit={()=>setForm(cur)} onMove={()=>{setAnnul(null);setPlacing(cur);}} onDuplicate={()=>dupliquer(cur)}
            onRanger={p=>setRanger({piece:p,depuis:p?cur.id:0,vers:cur.id})} onRemove={async()=>{
            try{await api("/api/stock/emplacements/"+cur.id,{method:"PUT",body:JSON.stringify({x_m:null,y_m:null})});setMsg({ok:cur.code+" retiré du plan (l'emplacement et son stock sont conservés)."});setAnnul(null);load();}catch(er){setMsg({err:er.message});}}}
            onDelete={async()=>{
              if(!window.confirm("Supprimer l'emplacement "+cur.code+" ? Il sera aussi retiré des pièces qui y sont rangées."))return;
              try{const r=await api("/api/stock/emplacements/"+cur.id,{method:"DELETE"});setSel(null);setAnnul(null);
                setMsg({ok:"Emplacement "+r.code+" supprimé"+(r.pieces?" et retiré de "+r.pieces+" pièce(s).":".")});load();reloadCtx();}catch(er){setMsg({err:er.message});}}}/>;
  const legend=<div className="stk-legend"><span className="stk-echelle"><i/>1 carré = 1 mètre</span>{[...new Set((plan?.emplacements||[]).map(e=>e.type||"Rayonnage"))].map(t=><span key={t} className="stk-legType"><i className={TYPE_TONE[t]}/><span>{t}</span></span>)}<span><i className="vide"/>Vide</span><span><i className="plein"/>En stock</span><span><i className="alerte"/>Sous le minimum</span><span><i className="hit"/>Pièce recherchée</span></div>;
  return <section className="stk-panel stk-plan">
    <div className="stk-toolbar wrap">
      <select value={magId} onChange={e=>{setMagId(Number(e.target.value));choisir(null);terminer();}} aria-label="Magasin">
        {mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}</select>
      <div className="stk-search stk-planSearch"><PackageSearch/><input placeholder="Localiser une pièce : référence, désignation…" value={q} onChange={e=>setQ(e.target.value)} aria-label="Localiser une pièce"/>
        {q&&<button type="button" className="stk-icon" aria-label="Effacer" onClick={()=>{setQ("");setMark(new Set());}}><X/></button>}</div>
      {(canCreate||canEdit)&&<button type="button" className={edit?"primary":"stk-ghost"} aria-pressed={edit} onClick={basculerEdition}><Pencil/> {edit?"Terminer":"Modifier le plan"}</button>}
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
          {vues}<button type="button" className="stk-ghost stk-planExpand" onClick={openFull}><Maximize2/> Agrandir</button>
          {edit&&canEdit&&<PlanSize api={api} plan={plan} onDone={()=>{load();reloadCtx();}} onError={m=>setMsg({err:m})}/>}
        </div>
        {aide}
        {full?<div className="stk-skel tall"/>:vue==="3d"?vue3d():<div className="stk-gridScroll">{grid()}</div>}
        {legend}
      </div>
      <aside className="stk-planSide">
        {cur?card()
          :<div className="stk-planInfo"><Grid3x3/><p>Cliquez sur un emplacement pour voir les pièces qu'il contient.</p></div>}
        {plan.non_places.length>0&&<div className="stk-planList"><h4>Emplacements hors plan ({plan.non_places.length})</h4>
          {plan.non_places.map(e=><div key={e.id} className={"stk-planItem"+(sel===e.id?" sel":"")}><button type="button" className="stk-link" onClick={()=>choisir(e)}><strong>{e.code}</strong> {e.nom}<small>{e.pieces.length} pièce(s)</small></button>
            {canEdit&&<button type="button" className="stk-mini" onClick={()=>{setVue("2d");setEdit(true);setAnnul(null);setPlacing(e);}}><Move/> Placer</button>}</div>)}</div>}
        {plan.sans_emplacement.length>0&&<div className="stk-planList"><h4>Rangées sans emplacement ({plan.sans_emplacement.length})</h4>
          {sansLim.visible.map(p=><div key={p.piece_id} className="stk-planItem"><button type="button" className="stk-link" onClick={()=>openPiece(p.piece_id)}><strong>{p.reference}</strong> {p.designation}<small>{fmt(p.physique)} {p.unite}</small></button>
            {canEdit&&all.length>0&&<button type="button" className="stk-mini" onClick={()=>setRanger({piece:p,depuis:0,vers:sel||""})}><Layers/> Ranger</button>}</div>)}<Pager state={sansLim} unit="pièce(s)"/></div>}
      </aside>
    </div>}
    {full&&plan&&<PlanFullscreen title={plan.magasin.code+" — "+plan.magasin.nom} cols={cols} rows={rows} grid={grid} vue3d={vue==="3d"?vue3d:null} outils={<>{(canCreate||canEdit)&&<button type="button" className={edit?"primary":"stk-ghost"} aria-pressed={edit} onClick={basculerEdition}><Pencil/> <span>{edit?"Terminer":"Modifier le plan"}</span></button>}{vues}</>} aide={<>{aide}<Notice message={msg} onClose={()=>setMsg(null)}/></>} legend={legend} onClose={closeFull}>
      {cur&&!drag&&!placing&&card()}</PlanFullscreen>}
    {form&&<PlaceForm api={api} magasin={plan.magasin} list={plan.emplacements} initial={form} onClose={()=>setForm(null)} codes={all.map(e=>e.code)}
      onDone={(t,e)=>{const copie=form.copie;setForm(null);setMsg({ok:t});if(e?.id)setSel(e.id);load();reloadCtx();
        if(copie&&e?.id){setVue("2d");setEdit(true);setPlacing(e);}}}/>}
    {ranger&&<RangerForm api={api} magasin={plan.magasin} list={all} libres={plan.sans_emplacement} initial={ranger} onClose={()=>setRanger(null)} onDone={(t,vers,piece)=>{setRanger(null);setMsg({ok:t});setSel(vers);setPart(piece);load();}}/>}
  </section>;
}

// Plan en plein écran : tout le plan tient dans l'écran à l'ouverture, puis zoom (boutons, pincement) et défilement.
const ZOOM_MAX=6,PADX=40,PADY=34;
function PlanFullscreen({title,cols,rows,grid,vue3d,outils,aide,legend,onClose,children}){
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
  const fit=size?Math.max(4,Math.min((size.w-PADX)/cols,(size.h-PADY)/rows)):0,c=Math.floor(fit*zoom*100)/100;
  return createPortal(<div className="stk stk-planFull" role="dialog" aria-modal="true" aria-label="Plan en plein écran">
    <header><strong>{title}</strong>
      {outils}
      {!vue3d&&<div className="stk-planZoom"><button type="button" className="stk-icon" aria-label="Zoom arrière" disabled={zoom<=1} onClick={()=>zoomTo(zoom/1.5)}><ZoomOut/></button>
        <button type="button" className="stk-mini" aria-label="Ajuster à l'écran" title="Ajuster à l'écran" onClick={()=>zoomTo(1)}>{Math.round(zoom*100)} %</button>
        <button type="button" className="stk-icon" aria-label="Zoom avant" disabled={zoom>=ZOOM_MAX} onClick={()=>zoomTo(zoom*1.5)}><ZoomIn/></button></div>}
      <button type="button" className="stk-ghost" onClick={onClose} aria-label="Quitter le plein écran"><Minimize2/> <span>Quitter</span></button></header>
    {aide&&<div className="stk-planFullAide">{aide}</div>}
    <div className={"stk-planFullScroll"+(c<26?" tiny":"")+(vue3d?" en3d":"")} ref={box}>{vue3d?vue3d():size&&grid({width:cols*c+"px",height:rows*c+"px","--plan-fs":Math.min(16,Math.max(6,c*.37))+"px"})}</div>
    <footer>{legend}</footer>
    {children&&<div className="stk-planFullCard">{children}</div>}
  </div>,document.getElementById("root")||document.body); // dans #root : la traduction FR/EN n'observe que cet élément
}

// Meuble vu de face : une case par étage (1 = le plus bas) et par travée (1 = à gauche, ou en haut du plan). Cliquable pour choisir une place.
function VueDeFace({e,niveau,travee,part,onPick}){
  const n=etages(e).n,T=travees(e);if(n<=1&&T<=1)return null;
  const dans=(i,t)=>e.pieces.filter(p=>positionConnue(e,p)&&(n<=1||p.niveau===i)&&(T<=1||p.travee===t));
  return <div className="stk-face"><div className="stk-faceGrid" style={{gridTemplateColumns:"18px repeat("+T+",minmax(0,1fr))"}} role="group" aria-label="Vue de face du meuble">
    {Array.from({length:n},(_,k)=>n-k).map(i=><React.Fragment key={i}><i>{i}</i>{Array.from({length:T},(_,k)=>k+1).map(t=>{const l=dans(i,t),on=niveau===i&&travee===t,cl=[l.length?"plein":"",l.some(p=>p.bas)?"alerte":"",on?"on":"",l.some(p=>p.piece_id===part)?"part":""].join(" "),ti="Étage "+i+", travée "+t+(l.length?" : "+l.map(p=>p.reference).join(", "):"");
      return onPick?<button type="button" key={t} className={cl} title={ti} aria-label={ti} aria-pressed={on} onClick={()=>onPick(i,t)}>{l.length||""}</button>:<span key={t} className={cl} title={ti}>{l.length||""}</span>;})}</React.Fragment>)}
    <i/>{Array.from({length:T},(_,k)=><i key={k}>{k+1}</i>)}</div>
    <small>Lignes : étages, le 1 est le plus bas. Colonnes : travées.</small></div>;
}
const place=(e,p)=>positionConnue(e,p)?[etages(e).n>1?"étage "+p.niveau:"",travees(e)>1?"travée "+p.travee:""].filter(Boolean).join(" · "):"Position non précisée";

function PlaceCard({e,edit,canRanger,canCreate,part,libres,openPiece,onClose,onEdit,onMove,onDuplicate,onRanger,onRemove,onDelete}){
  return <div className="stk-placeCard">
    <header><span className="stk-code">{e.code}</span><span className="stk-badge muted">{e.type||"Rayonnage"}</span>{e.actif===false&&<span className="stk-badge muted">Inactif</span>}
      <button type="button" className="stk-icon" aria-label="Fermer" onClick={onClose}><X/></button></header>
    {e.nom&&<p>{e.nom}</p>}
    <div className="stk-kpiRow small"><div><span>Références</span><strong>{e.pieces.length}</strong></div><div><span>Quantité</span><strong>{fmt(e.physique)}</strong></div>
      <div><span>Étagères</span><strong>{e.nb_etageres||"—"}</strong></div>
      <div><span>Longueur</span><strong>{metres(e.longueur_m)}</strong></div><div><span>Largeur</span><strong>{metres(e.largeur_m)}</strong></div><div><span>Hauteur</span><strong>{metres(e.hauteur_m)}</strong></div></div>
    <VueDeFace e={e} part={part}/>
    {e.pieces.length?<ul className="stk-placePieces">{e.pieces.map(p=><li key={p.piece_id+(p.vide?"v":"")} className={part===p.piece_id?"on":""}><button type="button" className="stk-link" onClick={()=>openPiece(p.piece_id)}>
      <strong>{p.reference}</strong><span>{p.designation}</span>{place(e,p)&&<small className={positionConnue(e,p)?"stk-pos":"stk-pos non"}>{place(e,p)}</small>}</button><b className={p.bas?"neg":""}>{p.vide?"vide":fmt(p.physique)}</b>{p.dedie&&<small className="stk-badge info">Dédiée</small>}
      {canRanger&&<button type="button" className="stk-icon" title="Changer la position" aria-label={"Changer la position de "+p.reference} onClick={()=>onRanger(p)}><Layers/></button>}</li>)}</ul>
      :<div className="stk-empty small"><Package/>Emplacement vide.</div>}
    {canRanger&&libres.length>0&&<button type="button" className="stk-mini stk-rangerIci" onClick={()=>onRanger(null)}><Layers/> Ranger une pièce ici</button>}
    {edit&&<footer><button type="button" className="stk-mini" onClick={onEdit}><Pencil/> Modifier</button>
      {canCreate&&<button type="button" className="stk-mini" onClick={onDuplicate}><Copy/> Dupliquer</button>}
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

// Ranger une pièce : emplacement, étage, travée et quantité.
function RangerForm({api,magasin,list,libres,initial,onClose,onDone}){
  const [pid,setPid]=useState(initial.piece?.piece_id||""),[vers,setVers]=useState(initial.vers),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const [niveau,setNiveau]=useState(initial.piece?.niveau||""),[travee,setTravee]=useState(initial.piece?.travee||"");
  const p=initial.piece||libres.find(x=>x.piece_id===Number(pid)),e=list.find(x=>x.id===Number(vers)),deplace=Number(vers)!==Number(initial.depuis);
  const [qte,setQte]=useState(initial.piece?.physique||"");
  const n=e?etages(e).n:1,T=e?travees(e):1,garde=(v,max)=>v&&v<=max?v:"";
  const choisir=v=>{const x=list.find(a=>a.id===Number(v));setVers(v);setNiveau(garde(niveau,x?etages(x).n:0));setTravee(garde(travee,x?travees(x):0));};
  const submit=async()=>{setBusy(true);setErr("");try{
    await api("/api/stock/magasins/"+magasin.id+"/ranger",{method:"POST",body:JSON.stringify({piece_id:p.piece_id,depuis:initial.depuis||0,vers:e.id,niveau:n>1?niveau||null:null,travee:T>1?travee||null:null,...(deplace?{quantite:qte}:{})})});
    onDone(p.reference+" rangée dans "+e.code+".",e.id,p.piece_id);}catch(er){setErr(er.message);}finally{setBusy(false);}};
  return <Modal title={p?"Ranger "+p.reference:"Ranger une pièce"} onClose={onClose} onSubmit={submit} busy={busy}>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      {!initial.piece&&<Field label="Pièce" full><select required value={pid} onChange={ev=>{setPid(ev.target.value);setQte(libres.find(x=>x.piece_id===Number(ev.target.value))?.physique||"");}}><option value="">Choisir une pièce</option>
        {libres.map(x=><option key={x.piece_id} value={x.piece_id} data-i18n-skip>{x.reference+" — "+x.designation+" ("+fmt(x.physique)+")"}</option>)}</select></Field>}
      <Field label="Emplacement"><select required value={vers} disabled={Boolean(initial.piece?.vide)} onChange={ev=>choisir(ev.target.value)}><option value="">Choisir un emplacement</option>
        {list.filter(x=>x.actif!==false||x.id===Number(vers)).map(x=><option key={x.id} value={x.id} data-i18n-skip>{x.code+(x.nom?" — "+x.nom:"")}</option>)}</select></Field>
      {deplace&&<Field label="Quantité à ranger"><input type="number" min="0" max={p?.physique||undefined} step="any" inputMode="decimal" required value={qte} onChange={ev=>setQte(ev.target.value)}/></Field>}
      {n>1&&<Field label="Étage"><select value={niveau} onChange={ev=>setNiveau(Number(ev.target.value)||"")}><option value="">Non précisé</option>{Array.from({length:n},(_,i)=><option key={i} value={i+1}>{i===0?"1 (le plus bas)":i+1===n?n+" (le plus haut)":i+1}</option>)}</select></Field>}
      {T>1&&<Field label="Travée"><select value={travee} onChange={ev=>setTravee(Number(ev.target.value)||"")}><option value="">Non précisée</option>{Array.from({length:T},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></Field>}
    </div>
    {e&&<VueDeFace e={e} niveau={n>1?niveau:1} travee={T>1?travee:1} part={p?.piece_id} onPick={(i,t)=>{setNiveau(n>1?i:"");setTravee(T>1?t:"");}}/>}
  </Modal>;
}

function PlaceForm({api,magasin,list,codes,initial,onClose,onDone}){
  // Emplacement sans mesures : sa taille actuelle sur le plan est proposée.
  const [d,setD]=useState(()=>{const f=footprint(initial),neuf=!initial.id&&!initial.copie;
    return {...initial,x_m:f.x,y_m:f.y,orientation:vertical(initial)?"V":"H",longueur_m:initial.longueur_m??(neuf?"":Math.max(f.w,f.h)),largeur_m:initial.largeur_m??(neuf?"":Math.min(f.w,f.h))};}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
  const submit=async()=>{setBusy(true);setErr("");try{
    const place=d.x_m!=null,code=String(d.code||"").trim().toUpperCase();
    if(!d.id&&codes.some(c=>c.toUpperCase()===code))throw new Error("Le nom "+code+" existe déjà dans ce magasin : choisissez un autre nom.");
    if(place&&!fits(list,magasin.colonnes,magasin.lignes,footprint({...d,x_m:Number(d.x_m)||0,y_m:Number(d.y_m)||0}),d.id))throw new Error("Avec cette taille ou cette position, l'emplacement dépasse du plan ou chevauche un autre emplacement.");
    const body={nom:d.nom,type:d.type,couleur:d.couleur||null,longueur_m:d.longueur_m,largeur_m:d.largeur_m,hauteur_m:d.hauteur_m??null,nb_etageres:d.nb_etageres??null,nb_travees:d.nb_travees??null,orientation:d.orientation,x_m:place?Number(d.x_m)||0:null,y_m:place?Number(d.y_m)||0:null,actif:d.actif!==false};
    const out=d.id?await api("/api/stock/emplacements/"+d.id,{method:"PUT",body:JSON.stringify(body)})
      :await api("/api/stock/magasins/"+magasin.id+"/emplacements",{method:"POST",body:JSON.stringify({...body,code})});
    onDone(d.id?"Emplacement "+d.code+" modifié.":"Emplacement "+code+(d.copie?" créé : placez-le sur le plan.":" créé dans "+magasin.code+"."),out);}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Emplacement "+d.code:d.copie?"Dupliquer "+d.copie:"Nouvel emplacement — "+magasin.code} onClose={onClose} onSubmit={submit} busy={busy} submitLabel={d.copie?"Créer et placer":undefined}>
    {err&&<Notice message={{err}}/>}
    {d.copie&&<div className="stk-planHint"><Copy/> <span>Donnez un nouveau nom à la copie. Vous choisirez ensuite sa place sur le plan. Les pièces ne sont pas copiées.</span></div>}
    <div className="stk-form">
      <Field label={d.copie?"Nouveau nom (code)":"Code"}><input value={d.code||""} autoFocus={Boolean(d.copie)} disabled={Boolean(d.id)} onChange={e=>set("code",e.target.value.toUpperCase())} required maxLength={40} placeholder="ex. A-01"/></Field>
      <Field label="Type"><select value={d.type||"Rayonnage"} onChange={e=>set("type",e.target.value)}>{PLACE_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
      <Field label="Description" full><input value={d.nom||""} onChange={e=>set("nom",e.target.value)} maxLength={120} placeholder="Allée A, étagère 1, niveau 3"/></Field>
      <Field label="Longueur réelle (m)"><input type="number" min="0.01" max="100" step="0.01" inputMode="decimal" required value={d.longueur_m??""} onChange={e=>set("longueur_m",e.target.value)} placeholder="ex. 7"/></Field>
      <Field label="Largeur réelle (m)"><input type="number" min="0.01" max="100" step="0.01" inputMode="decimal" required value={d.largeur_m??""} onChange={e=>set("largeur_m",e.target.value)} placeholder="ex. 0,6"/></Field>
      <Field label="Hauteur réelle (m)"><input type="number" min="0.01" max="30" step="0.01" inputMode="decimal" value={d.hauteur_m??""} onChange={e=>set("hauteur_m",e.target.value)} placeholder="ex. 2,4"/></Field>
      <Field label="Nombre d'étagères"><input type="number" min="1" max="50" step="1" inputMode="numeric" value={d.nb_etageres??""} onChange={e=>set("nb_etageres",e.target.value)} placeholder="ex. 6"/></Field>
      <Field label="Nombre de travées"><input type="number" min="1" max="50" step="1" inputMode="numeric" value={d.nb_travees??""} onChange={e=>set("nb_travees",e.target.value)} placeholder="ex. 7"/></Field>
      <Field label="Sens de la longueur sur le plan"><select value={d.orientation} onChange={e=>set("orientation",e.target.value)}><option value="H">Horizontal</option><option value="V">Vertical</option></select></Field>
      {d.x_m!=null&&<><Field label="Position depuis la gauche (m)"><input type="number" min="0" max="40" step="0.01" inputMode="decimal" required value={d.x_m} onChange={e=>set("x_m",e.target.value)}/></Field>
      <Field label="Position depuis le haut (m)"><input type="number" min="0" max="40" step="0.01" inputMode="decimal" required value={d.y_m} onChange={e=>set("y_m",e.target.value)}/></Field></>}
      <Field label="Couleur (facultatif)"><div className="stk-inline"><input type="color" value={d.couleur||"#2f6f8f"} onChange={e=>set("couleur",e.target.value)}/>{d.couleur&&<button type="button" className="stk-mini" onClick={()=>set("couleur","")}>Par défaut</button>}</div></Field>
      {d.id&&<label className="stk-check"><input type="checkbox" checked={d.actif!==false} onChange={e=>set("actif",e.target.checked)}/> Emplacement actif</label>}
    </div>
  </Modal>;
}
