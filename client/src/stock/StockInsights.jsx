// Alertes intelligentes, rapports (Excel / PDF via impression) et paramètres du stock (catégories, unités, journal).
import React,{useEffect,useState} from "react";
import {BellRing,FileSpreadsheet,Printer,Plus,Tags,Ruler,ScrollText,AlertTriangle,Gauge,Coins,RefreshCw,ShieldCheck,Search,X,ChevronDown,ChevronUp} from "lucide-react";
import {fmt,dateTime,Badge,Notice,Field,download,critLabel} from "./stockShared.jsx";
import {uiLocale} from "../projects/projectI18n.js";
import {printStockReport} from "./stockReportPrint.js";
import {Paged} from "../table/Pager.jsx";

// Alertes : familles (urgent / à surveiller / optimisation), groupes par type repliables, 5 lignes puis « Afficher tout ».
const ALERT_TYPES=[["rupture","Ruptures","urgent"],["minimum","Sous minimum","watch"],
  ["rupture_prevue","Rupture prévue < 15 j","watch"],["consommation","Consommation inhabituelle","watch"],["surstock","Surstock","optim"],["dormant","Dormantes","optim"]];
const ALERT_FAMILIES=[["urgent","Urgent","À traiter tout de suite"],["watch","À surveiller","Risque de rupture prochaine"],["optim","Optimisation","Stock immobilisé"]];
const GROUP_LIMIT=5;
export function Alerts({api,openPiece}){
  const [rows,setRows]=useState(null),[err,setErr]=useState(""),[code,setCode]=useState(""),[q,setQ]=useState(""),[crit,setCrit]=useState(false),
    [closed,setClosed]=useState(()=>new Set()),[full,setFull]=useState(()=>new Set());
  useEffect(()=>{api("/api/stock/alertes").then(setRows).catch(e=>setErr(e.message));},[]);
  if(err)return <Notice message={{err}}/>;
  if(!rows)return <div className="stk-skel tall"/>;
  const count=k=>rows.filter(a=>a.code===k).length;
  const list=rows.filter(a=>(!code||a.code===code)&&(!crit||a.critique)&&(!q||(a.reference+" "+a.designation).toLowerCase().includes(q.toLowerCase())));
  const groups=ALERT_TYPES.map(([k,l,f])=>({k,l,f,items:list.filter(a=>a.code===k)})).filter(g=>g.items.length);
  const flip=(set,setter,k)=>setter(s=>{const n=new Set(s);n.has(k)?n.delete(k):n.add(k);return n;});
  const allClosed=groups.length>0&&groups.every(g=>closed.has(g.k));
  return <section className="stk-panel stk-alertsPage">
    <div className="stk-alertFams">{ALERT_FAMILIES.map(([f,l,sub])=>{const types=ALERT_TYPES.filter(t=>t[2]===f),n=types.reduce((t,[k])=>t+count(k),0);
      return <article key={f} className={"stk-alertFam fam-"+f+(n?"":" isEmpty")}>
        <header><span className="stk-famDot" aria-hidden="true"/><div><h3>{l}</h3><small>{sub}</small></div><strong>{n}</strong></header>
        <div className="stk-famTypes">{types.map(([k,tl])=><button type="button" key={k} aria-pressed={code===k} className={code===k?"on":""} disabled={!count(k)&&code!==k}
          onClick={()=>setCode(code===k?"":k)}><span>{tl}</span><b>{count(k)}</b></button>)}</div></article>;})}</div>

    <div className="stk-toolbar wrap stk-alertTools">
      <div className="stk-search"><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Référence ou désignation…" aria-label="Chercher une alerte"/></div>
      <label className="stk-check"><input type="checkbox" checked={crit} onChange={e=>setCrit(e.target.checked)}/> Pièces critiques (A) seulement</label>
      {code&&<button type="button" className="stk-mini" onClick={()=>setCode("")}><X/> {ALERT_TYPES.find(t=>t[0]===code)?.[1]}</button>}
      {groups.length>0&&<button type="button" className="stk-mini stk-alertAll" onClick={()=>setClosed(allClosed?new Set():new Set(groups.map(g=>g.k)))}>
        {allClosed?<><ChevronDown/> Tout afficher</>:<><ChevronUp/> Tout réduire</>}</button>}
    </div>

    {!groups.length?<div className="stk-empty"><BellRing/>{rows.length?"Aucune alerte ne correspond aux filtres.":"Aucune alerte : le stock est en ordre."}</div>:
    <div className="stk-alertGroups">{groups.map(g=>{const open=!closed.has(g.k),all=full.has(g.k),shown=all?g.items:g.items.slice(0,GROUP_LIMIT);
      return <section key={g.k} className={"stk-alertGroup fam-"+g.f+(open?"":" closed")}>
        <button type="button" className="stk-alertGroupHead" aria-expanded={open} onClick={()=>flip(closed,setClosed,g.k)}>
          <span className="stk-famDot" aria-hidden="true"/><h4>{g.l}</h4><span className="stk-alertCount">{g.items.length}</span>
          <span className="stk-alertToggle">{open?<><ChevronUp/> Réduire</>:<><ChevronDown/> Afficher</>}</span></button>
        {open&&<><Paged rows={shown} unit="alerte(s)">{pageRows=><div className="tableWrap stk-table stk-alertTable"><table>
          <thead><tr><th>Pièce</th><th>Détail</th><th className="num">Disponible</th><th className="num">Minimum</th><th>Criticité</th><th/></tr></thead>
          <tbody>{pageRows.map((a,i)=><tr key={a.piece_id+"-"+i} className={"lvl"+a.niveau}>
            <td data-label="Pièce"><strong>{a.reference}</strong><small>{a.designation}</small></td>
            <td data-label="Détail">{a.label}</td>
            <td className="num" data-label="Disponible"><b className={Number(a.disponible)<=0?"bad":""}>{fmt(a.disponible)}</b></td>
            <td className="num" data-label="Minimum">{a.stock_min>0?fmt(a.stock_min):"—"}</td>
            <td data-label="Criticité"><span className={"stk-critTag crit-"+critLabel(a.criticite).toLowerCase()}>{critLabel(a.criticite)}</span></td>
            <td className="stk-alertAct"><button type="button" className="stk-mini" onClick={()=>openPiece(a.piece_id)}>Ouvrir</button></td></tr>)}</tbody></table></div>}</Paged>
          {g.items.length>GROUP_LIMIT&&<button type="button" className="stk-alertMore" onClick={()=>flip(full,setFull,g.k)}>
            {all?<><ChevronUp/> Réduire à {GROUP_LIMIT} lignes</>:<><ChevronDown/> Afficher tout ({g.items.length})</>}</button>}</>}
      </section>;})}</div>}

    <details className="stk-alertHelp"><summary>Comment les alertes sont-elles calculées ?</summary>
      <p>Les alertes sont calculées sur le stock disponible, la consommation réelle WO/PM (30 derniers jours comparés à la moyenne des 6 mois précédents). Les réglages se trouvent dans Stock › Paramètres › Analyse.</p></details>
  </section>;
}

const REPORTS=[["magasin","Stock par magasin"],["categorie","Stock par catégorie"],["equipement","Stock par équipement"],["unite","Stock par unité"],["consommation","Consommation de pièces"],
  ["wo","Consommation WO"],["pm","Consommation PM"],["mouvements","Mouvements de stock"],["critiques","Pièces critiques"],["stock_bas","Stock bas"],["ecarts","Écarts d'inventaire"]];
export function Reports({api}){
  const [type,setType]=useState("magasin"),[du,setDu]=useState(""),[au,setAu]=useState(""),[data,setData]=useState(null),[err,setErr]=useState(""),[loading,setLoading]=useState(false);
  const qs=()=>new URLSearchParams(Object.entries({du,au}).filter(([,v])=>v)).toString();
  useEffect(()=>{setLoading(true);setErr("");api("/api/stock/rapports/"+type+"?"+qs()).then(setData).catch(e=>setErr(e.message)).finally(()=>setLoading(false));},[type,du,au]);
  const periodic=["consommation","wo","pm","mouvements","equipement"].includes(type);
  return <section className="stk-panel stk-report">
    <div className="stk-toolbar wrap noPrint">
      <select value={type} onChange={e=>setType(e.target.value)}>{REPORTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
      {periodic&&<><input type="date" value={du} onChange={e=>setDu(e.target.value)} aria-label="Du"/><input type="date" value={au} onChange={e=>setAu(e.target.value)} aria-label="Au"/></>}
      <button type="button" className="stk-ghost" onClick={()=>download("/api/stock/rapports/"+type+"?format=xlsx&"+qs(),"Stock_"+type+".xlsx").catch(e=>setErr(e.message))}><FileSpreadsheet/> Excel</button>
      <button type="button" className="stk-ghost" disabled={loading||!data} onClick={()=>printStockReport(type,data).catch(e=>setErr(e.message))}><Printer/> PDF / Imprimer</button>
    </div>
    {err&&<Notice message={{err}}/>}
    {loading||!data?<div className="stk-skel tall"/>:<>
      <h3 className="stk-reportTitle">{data.titre}<small>SOPHAL GMAO · {new Date().toLocaleString(uiLocale())} · {data.lignes.length} ligne(s)</small></h3>
      {!data.lignes.length?<div className="stk-empty">Aucune donnée pour ce rapport.</div>:
      <Paged rows={data.lignes} resetKey={type}>{pageRows=><div className="tableWrap stk-table"><table><thead><tr>{data.colonnes.map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{pageRows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className={typeof c==="number"?"num":""}>{typeof c==="number"?fmt(c):c}</td>)}</tr>)}</tbody></table></div>}</Paged>}
    </>}
  </section>;
}

// Libellés lisibles du journal (action technique → texte, table → objet).
const AUDIT_LABELS={ajustement:"Ajustement de stock",correction_quantite:"Correction de quantité",bon_cree:"Demande de pièces créée",bon_approuve:"Demande approuvée",
  bon_servi:"Sortie validée",bon_refuse:"Demande refusée",bon_annule:"Demande annulée",bon_supprime:"Demande supprimée",categorie_creee:"Catégorie créée",
  categorie_modifiee:"Catégorie modifiée",compatibilite_ajoutee:"Équipement compatible ajouté",compatibilite_retiree:"Équipement compatible retiré",
  demande_creee:"Demande WO créée",demande_validee:"Demande WO validée",demande_rejetee:"Demande WO rejetée",demande_cloturee:"Demande WO clôturée",
  emplacement_cree:"Emplacement créé",emplacement_modifie:"Emplacement modifié",emplacement_supprime:"Emplacement supprimé",piece_rangee:"Pièce rangée",fournisseur_cree:"Fournisseur ajouté",
  fournisseur_modifie:"Fournisseur modifié",fournisseur_supprime:"Fournisseur supprimé",import_excel:"Import Excel",inventaire_cree:"Inventaire ouvert",
  inventaire_valide:"Inventaire validé",kit_retire:"Kit PM retiré",magasin_cree:"Magasin créé",magasin_modifie:"Magasin modifié",parametres_analyse:"Paramètres d'analyse",
  piece_creee:"Pièce créée",piece_modifiee:"Pièce modifiée",plan_modifie:"Plan modifié",seuils_modifies:"Seuils modifiés",taux_change:"Taux de change",
  transfert_cree:"Transfert créé",transfert_expedie:"Transfert expédié",transfert_recu:"Transfert reçu",pieces_supprimees:"Pièces supprimées",pieces_toutes_supprimees:"Toutes les pièces supprimées",commande_achat_creee:"Commande d'achat créée"};
const AUDIT_OBJETS={stk_mouvements:"Mouvement",stk_bons:"Demande",stk_categories:"Catégorie",stk_piece_machines:"Compatibilité",stk_demandes:"Demande WO",
  stk_emplacements:"Emplacement",stk_fournisseurs:"Fournisseur",stk_inventaires:"Inventaire",stk_kits_pm:"Kit PM",stk_magasins:"Magasin",stk_parametres:"Paramètres",
  stk_pieces:"Pièce",stk_transferts:"Transfert",stk_taux_change:"Taux",stk_commandes_achat:"Commande d'achat"};
const auditFamille=a=>/^bon_|^demande_/.test(a)?"Demandes":/^piece|^seuils|^compatibilite|^kit|^categorie/.test(a)?"Catalogue":/^magasin|^emplacement|^plan/.test(a)?"Magasins":
  /^ajustement|^correction|^inventaire|^transfert/.test(a)?"Mouvements":/^fournisseur/.test(a)?"Fournisseurs":"Paramètres";
const auditLabel=a=>AUDIT_LABELS[a]||(a.charAt(0).toUpperCase()+a.slice(1)).replace(/_/g," ");

// Paramètres du Stock, rangés par thème : référentiels, prix et devises, analyse, droits et journal.
export function StockSettings({api,ctx,reloadCtx,go}){
  const [cat,setCat]=useState(""),[unit,setUnit]=useState({code:"",libelle:""}),[msg,setMsg]=useState(null),[audit,setAudit]=useState(null),[aq,setAq]=useState(""),[af,setAf]=useState("");
  useEffect(()=>{if(ctx.droits.stock_magasins.edit)api("/api/stock/audit").then(setAudit).catch(()=>{});},[]);
  const auditRows=(audit||[]).filter(a=>(!af||auditFamille(a.action)===af)&&(!aq||(auditLabel(a.action)+" "+(a.utilisateur_nom||"")+" "+a.entite_id).toLowerCase().includes(aq.toLowerCase())));
  const post=async(path,body,ok,method="POST")=>{try{await api(path,{method,body:JSON.stringify(body)});setMsg({ok});reloadCtx();}catch(e){setMsg({err:e.message});}};
  const ok=t=>setMsg({ok:t}),ko=e=>setMsg({err:e});
  const tops=ctx.categories.filter(c=>!c.parent_id),subs=ctx.categories.filter(c=>c.parent_id);
  const sections=[["ref","Référentiels",ctx.droits.stock.edit],["prix","Prix et devises",ctx.droits.stock_couts?.view],["analyse","Analyse",ctx.droits.stock_magasins.edit],["journal","Droits et journal",true]].filter(x=>x[2]);
  const jump=id=>document.getElementById("stk-set-"+id)?.scrollIntoView({behavior:"smooth",block:"start"});
  return <section className="stk-panel stk-setPage">
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <nav className="stk-setJump" aria-label="Sections des paramètres">{sections.map(([id,l])=><button type="button" key={id} onClick={()=>jump(id)}>{l}</button>)}</nav>

    {ctx.droits.stock.edit&&<section id="stk-set-ref" className="stk-setSection">
      <header><h3>Référentiels</h3><p>Listes utilisées dans le catalogue des pièces.</p></header>
      <div className="stk-setGrid two">
        <article className="stk-setCard"><div className="stk-setHead"><Tags/><div><h4>Catégories</h4><small>{tops.length} catégorie(s) · {subs.length} sous-catégorie(s)</small></div>
            {go&&<button type="button" className="stk-mini" onClick={()=>go("categories")}>Gérer</button>}</div>
          <div className="stk-chips stk-setChips">{tops.map(c=><span key={c.id} className={"stk-chip"+(c.actif===false?" off":"")}>{c.nom}
            <button type="button" title={c.actif===false?"Réactiver":"Désactiver"} aria-label={(c.actif===false?"Réactiver ":"Désactiver ")+c.nom} onClick={()=>post("/api/stock/categories/"+c.id,{actif:c.actif===false},c.actif===false?"Catégorie réactivée.":"Catégorie désactivée.","PUT")}>{c.actif===false?"↺":"×"}</button></span>)}</div>
          <form className="stk-setForm" onSubmit={e=>{e.preventDefault();if(cat.trim())post("/api/stock/categories",{nom:cat},"Catégorie ajoutée.").then(()=>setCat(""));}}>
            <input value={cat} onChange={e=>setCat(e.target.value)} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie"/><button type="submit" className="stk-mini accent"><Plus/> Ajouter</button></form></article>
        <article className="stk-setCard"><div className="stk-setHead"><Ruler/><div><h4>Unités de mesure</h4><small>{ctx.unites_mesure.length} unité(s)</small></div></div>
          <div className="stk-chips stk-setChips">{ctx.unites_mesure.map(u=><span key={u.code} className="stk-chip" title={u.code}>{u.libelle}</span>)}</div>
          <form className="stk-setForm" onSubmit={e=>{e.preventDefault();if(unit.code.trim())post("/api/stock/unites-mesure",unit,"Unité ajoutée.").then(()=>setUnit({code:"",libelle:""}));}}>
            <input value={unit.code} onChange={e=>setUnit({...unit,code:e.target.value})} placeholder="Code (ex. Rouleau)" aria-label="Code"/>
            <input value={unit.libelle} onChange={e=>setUnit({...unit,libelle:e.target.value})} placeholder="Libellé" aria-label="Libellé"/><button type="submit" className="stk-mini accent"><Plus/> Ajouter</button></form></article>
      </div></section>}

    {ctx.droits.stock_couts?.view&&<section id="stk-set-prix" className="stk-setSection">
      <header><h3>Prix et devises</h3><p>Une pièce saisie en dollar ou en euro est convertie en DA avec ce taux au moment de l'enregistrement.</p></header>
      <RateSettings api={api} canEdit={Boolean(ctx.droits.stock_couts?.edit)} onSaved={ok} onError={ko}/></section>}

    {ctx.droits.stock_magasins.edit&&<section id="stk-set-analyse" className="stk-setSection">
      <header><h3>Analyse intelligente</h3><p>Réglages des calculs de réapprovisionnement, des besoins PM et des pièces dormantes.</p></header>
      <AnalysisSettings api={api} onSaved={ok} onError={ko}/></section>}

    <section id="stk-set-journal" className="stk-setSection">
      <header><h3>Droits et journal</h3><p>Qui peut faire quoi, et la trace des opérations sensibles.</p></header>
      <div className="stk-setInfo"><ShieldCheck/><p>Les droits se règlent dans <strong>Paramètres › Autorisations</strong>, lignes « Stock — … » (par rôle, poste ou personne). Les opérations sur un magasin demandent en plus qu'il soit affecté à une de vos unités, ou que vous en soyez responsable ou magasinier.</p></div>
      {audit&&<article className="stk-setCard stk-journal"><div className="stk-setHead"><ScrollText/><div><h4>Journal des opérations sensibles</h4><small>{audit.length} opération(s) enregistrée(s)</small></div></div>
        <div className="stk-journalTools"><div className="stk-search"><Search/><input value={aq} onChange={e=>setAq(e.target.value)} placeholder="Action, utilisateur, n°…" aria-label="Chercher dans le journal"/></div>
          <select value={af} onChange={e=>setAf(e.target.value)} aria-label="Type d'opération"><option value="">Toutes les opérations</option>{["Catalogue","Demandes","Mouvements","Magasins","Fournisseurs","Paramètres"].map(f=><option key={f} value={f}>{f}</option>)}</select></div>
        {!auditRows.length?<div className="stk-empty">Aucune opération.</div>:<Paged rows={auditRows} resetKey={aq+"|"+af} unit="opération(s)">{pageRows=>
          <ol className="stk-journalList">{pageRows.map(a=><li key={a.id}>
            <span className={"stk-journalDot fam-"+auditFamille(a.action).toLowerCase()} aria-hidden="true"/>
            <div className="stk-journalMain"><strong>{auditLabel(a.action)}</strong><small>{(AUDIT_OBJETS[a.entite]||a.entite)+(a.entite_id?" n° "+a.entite_id:"")}</small></div>
            <div className="stk-journalMeta"><span>{a.utilisateur_nom||"—"}</span><time>{dateTime(a.cree_le)}</time></div></li>)}</ol>}</Paged>}
      </article>}
    </section>
  </section>;
}

function AnalysisSettings({api,onSaved,onError}){
  const [d,setD]=useState(null);
  useEffect(()=>{api("/api/stock/analyse").then(x=>setD(x.parametres)).catch(()=>{});},[]);
  if(!d)return null;
  const F=[["horizon_pm_jours","Horizon des besoins PM (jours)","PM planifiées prises en compte."],["couverture_cible_jours","Couverture cible (jours)","Stock visé pour le réapprovisionnement."]];
  return <article className="stk-setCard">
    <form className="stk-paramGrid stk-setParams" onSubmit={async e=>{e.preventDefault();try{setD(await api("/api/stock/parametres/analyse",{method:"PUT",body:JSON.stringify(d)}));onSaved("Paramètres d'analyse enregistrés.");}catch(x){onError(x.message);}}}>
      {F.map(([k,l,h])=><label key={k} className="stk-field"><span>{l}</span><input type="number" min="0" value={d[k]} onChange={e=>setD({...d,[k]:e.target.value})}/><small>{h}</small></label>)}
      <div className="stk-setActions"><button type="submit" className="stk-mini accent">Enregistrer</button></div></form></article>;
}

// Taux de change vers le dinar : automatique (service public, relu toutes les 6 h) ou fixé à la main.
function RateSettings({api,canEdit,onSaved,onError}){
  const [d,setD]=useState(null),[edit,setEdit]=useState({}),[busy,setBusy]=useState(false);
  const load=force=>api("/api/stock/taux"+(force?"?actualiser=1":"")).then(setD).catch(e=>onError(e.message));
  useEffect(()=>{load();},[]);
  const save=async(devise,body,ok)=>{setBusy(true);try{setD(await api("/api/stock/taux/"+devise,{method:"PUT",body:JSON.stringify(body)}));setEdit(x=>({...x,[devise]:""}));onSaved(ok);}
    catch(e){onError(e.message);}finally{setBusy(false);}};
  const when=x=>x?new Date(x).toLocaleString(uiLocale(),{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";
  return <article className="stk-setCard">
    <div className="stk-setHead"><Coins/><div><h4>Taux de change</h4><small>Automatique : taux officiel, mis à jour toutes les 6 heures. Vous pouvez fixer votre propre taux.</small></div>
      <button type="button" className="stk-mini" onClick={()=>load(true)}><RefreshCw/> Actualiser</button></div>
    {!d?<p className="stk-meta">Chargement…</p>:<div className="stk-rates">
      {["USD","EUR"].map(c=>{const r=d.taux?.[c];return <div key={c} className="stk-rate">
        <div className="stk-rateHead"><strong>1 {c==="USD"?"$":"€"} = {r?Number(r.taux).toLocaleString(uiLocale(),{maximumFractionDigits:4})+" DA":"—"}</strong>
          {r&&<span className={"stk-badge "+(r.source==="manuel"?"warn":"info")}>{r.source==="manuel"?"Fixé à la main":"Automatique"}</span>}</div>
        <small>Mis à jour le {when(r?.maj_le)}{r?.source==="manuel"&&r.maj_par?" par "+r.maj_par:""}</small>
        {canEdit&&<form className="stk-inline" onSubmit={e=>{e.preventDefault();if(edit[c])save(c,{taux:edit[c]},"Taux "+c+" fixé.");}}>
          <input type="number" min="0" step="0.0001" inputMode="decimal" value={edit[c]||""} onChange={e=>setEdit(x=>({...x,[c]:e.target.value}))} placeholder="Fixer un taux" aria-label={"Taux "+c}/>
          <button type="submit" className="stk-mini" disabled={busy||!edit[c]}>Fixer</button>
          {r?.source==="manuel"&&<button type="button" className="stk-mini" disabled={busy} onClick={()=>save(c,{auto:true},"Taux "+c+" automatique rétabli.")}><RefreshCw/> Automatique</button>}</form>}
      </div>;})}
      {d.erreur&&<p className="stk-meta stk-rateWarn">Mise à jour automatique impossible pour le moment ({d.erreur}). Le dernier taux connu reste utilisé.</p>}
    </div>}
  </article>;
}
