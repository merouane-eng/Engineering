import React, {useEffect,useRef,useState} from "react";
import {useLanguage} from "./i18n.jsx";
import {readStockParts, readStockRequests, createStockRequest, markStockRequestNotificationRead} from "./stockRelationsApi.js";
import {eligibleStockProductsForEquipment} from "./stockRelations.js";
import {StockRelationsAccess, useStockRelations, useStockRelationsData} from "./StockRelationsSession.jsx";
import "./stockCompatibility.css";

const requestStatuses = {
  pending: "En attente", approved: "Approuvée", rejected: "Rejetée", prepared: "Préparée",
  issued: "Sortie", fulfilled: "Terminée", completed: "Terminée", cancelled: "Annulée", canceled: "Annulée",
  submitted: "Soumise", partially_issued: "Sortie partielle"
};

const requestPriorities = {low: "Faible", normal: "Normale", high: "Haute", urgent: "Urgente", critical: "Critique"};

function StockIcon({name}) {
  const paths = {
    box: <><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></>,
    scan: <><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 12h10M7 9h10M7 15h6"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></>
  };
  return <svg className="stock-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.box}</svg>;
}

function searchText(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[\u2010-\u2015\u2212]/g, "-").trim().toLowerCase();
}

function matches(query, ...fields) {
  return searchText(fields.flat().join(" ")).includes(searchText(query));
}

function PartsTable({data, query}) {
  const products = new Map(data.products.map(product => [product.id, product]));
  const stockByProduct = new Map();
  for(const balance of data.balances||[])stockByProduct.set(balance.product_id,(stockByProduct.get(balance.product_id)||0)+Number(balance.quantity_on_hand||0));
  const tagsByProduct = new Map();
  for (const row of data.compatibility) {
    if (!row.product_id || !row.equipment_tag) continue;
    if (!tagsByProduct.has(row.product_id)) tagsByProduct.set(row.product_id, new Set());
    tagsByProduct.get(row.product_id).add(row.equipment_tag);
  }
  const rows = data.details.map(part => {
    const product = products.get(part.product_id);
    return {
      id: part.id, name: product?.name, sku: product?.sku, reference: part.part_number,
      manufacturer: part.manufacturer, oem: part.manufacturer_reference,
      tags: [...(tagsByProduct.get(part.product_id) || [])], stock:stockByProduct.get(part.product_id)||0
    };
  }).filter(part => matches(query, part.name, part.sku, part.reference, part.manufacturer, part.oem, part.tags));
  if (!rows.length) return <p role="status">{query ? "Aucune pièce ne correspond à la recherche." : "Aucune pièce de rechange accessible dans cette entreprise."}</p>;
  return <div className="stock-compatibility-table"><table>
    <caption>Catalogue Gestion Stock Pro</caption>
    <thead><tr><th scope="col">Désignation</th><th scope="col">SKU / référence</th><th scope="col">Fabricant / OEM</th><th scope="col">Stock physique autorisé</th><th scope="col">Équipements compatibles</th></tr></thead>
    <tbody>{rows.map(part => <tr key={part.id}>
      <td>{part.name || part.reference || "Désignation indisponible"}</td>
      <td>{[...new Set([part.sku, part.reference].filter(Boolean))].join(" · ") || "—"}</td>
      <td>{[part.manufacturer, part.oem].filter(Boolean).join(" · ") || "—"}</td>
      <td>{new Intl.NumberFormat("fr-FR",{maximumFractionDigits:3}).format(part.stock)}</td>
      <td>{part.tags.join(", ") || "—"}</td>
    </tr>)}</tbody>
  </table></div>;
}

function RequestsTable({data, query}) {
  const {language} = useLanguage();
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const quantity = new Intl.NumberFormat(locale, {maximumFractionDigits: 3});
  const products = new Map(data.products.map(product => [product.id, product]));
  const warehouses = new Map(data.warehouses.map(warehouse => [warehouse.id, warehouse.name]));
  const itemsByRequest = new Map();
  for (const item of data.items) {
    if (!itemsByRequest.has(item.request_id)) itemsByRequest.set(item.request_id, []);
    itemsByRequest.get(item.request_id).push(item);
  }
  const requests = data.headers.map(header => ({
    ...header,
    statusName: requestStatuses[header.status] || header.status,
    items: (itemsByRequest.get(header.id) ?? []).map(item => ({
      ...item,
      name: [products.get(item.product_id)?.sku, products.get(item.product_id)?.name].filter(Boolean).join(" · "),
      warehouse: warehouses.get(item.warehouse_id)
    }))
  })).filter(row => matches(query, row.request_number, row.equipment_tag, row.work_order_reference, row.statusName, row.items.map(item => item.name)))
    .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  if (!requests.length) return <p role="status">{query ? "Aucune demande ne correspond à la recherche." : "Aucune demande de pièces accessible dans cette entreprise."}</p>;
  return <div className="stock-compatibility-table"><table>
    <caption>Suivi des demandes Gestion Stock Pro</caption>
    <thead><tr><th scope="col">N° demande</th><th scope="col">Équipement / OT</th><th scope="col">Statut</th><th scope="col">Pièces et quantités</th></tr></thead>
    <tbody>{requests.map(row => <tr key={row.id}>
      <td><strong>{row.request_number}</strong>{row.created_at && <small>{new Date(row.created_at).toLocaleDateString(locale)}</small>}</td>
      <td>{row.equipment_tag || "—"}{row.work_order_reference && <small>{row.work_order_reference}</small>}</td>
      <td>{row.statusName || "—"}
        {row.priority && <small>{requestPriorities[row.priority] || row.priority}</small>}
        {row.required_date && <small>{new Date(row.required_date).toLocaleDateString(locale, {timeZone: "UTC"})}</small>}
      </td>
      <td>{row.items.length ? <ul className="stock-request-lines">{row.items.map(item => <li key={item.id}>
        <strong>{item.name || "Référence indisponible"}</strong>
        {item.warehouse && <small>{item.warehouse}</small>}
        <small><span>Demandé</span> {item.requested_quantity == null ? "—" : quantity.format(item.requested_quantity)} · <span>Approuvé</span> {item.approved_quantity == null ? "—" : quantity.format(item.approved_quantity)} · <span>Sorti</span> {item.issued_quantity == null ? "—" : quantity.format(item.issued_quantity)}</small>
      </li>)}</ul> : "Aucune ligne accessible"}</td>
    </tr>)}</tbody>
  </table></div>;
}



function EquipmentQrScanner({onDetected,onClose}){
 const videoRef=useRef(null),[error,setError]=useState("");
 useEffect(()=>{
  let active=true,stream=null,frame=0;
  const stop=()=>{active=false;if(frame)cancelAnimationFrame(frame);stream?.getTracks().forEach(track=>track.stop());};
  const start=async()=>{
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error("Caméra indisponible. Autorisez la caméra sur un site HTTPS.");
    if(!("BarcodeDetector" in window))throw new Error("Le scan QR n’est pas pris en charge par ce navigateur. Utilisez le champ de code équipement.");
    const detector=new window.BarcodeDetector({formats:["qr_code"]});
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    if(!active)return;
    videoRef.current.srcObject=stream;await videoRef.current.play();
    const scan=async()=>{if(!active)return;try{const codes=await detector.detect(videoRef.current);const value=codes.find(x=>x.rawValue)?.rawValue;if(value){onDetected(value);stop();return;}}catch{}frame=requestAnimationFrame(scan);};
    scan();
   }catch(e){if(active)setError(e.message||"Impossible d’ouvrir la caméra.");}
  };
  void start();return stop;
 },[onDetected]);
 return <div className="stock-qr-scanner"><div className="stock-qr-scanner-head"><strong>Scanner l’équipement</strong><button type="button" onClick={onClose}>Fermer</button></div><video ref={videoRef} autoPlay muted playsInline />{error&&<p role="alert">{error}</p>}</div>;
}

function StockRequestForm({company,session,data,onCreated}){
 const [equipmentId,setEquipmentId]=useState(""),[lines,setLines]=useState([{productId:"",warehouseId:"",quantity:"1",notes:""}]),[priority,setPriority]=useState("normal"),[workOrder,setWorkOrder]=useState(""),[requiredDate,setRequiredDate]=useState(""),[justification,setJustification]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[scannerOpen,setScannerOpen]=useState(false),[manualTag,setManualTag]=useState("");
 const equipment=data.equipment||[],selected=equipment.find(x=>x.id===equipmentId);
 const eligibleIds=eligibleStockProductsForEquipment(selected,data.compatibility||[],data.unitAssignments||[]);
 const equipmentCompatibleIds=new Set((data.compatibility||[]).filter(row=>selected&&(row.equipment_id===selected.id||(!row.equipment_id&&String(row.equipment_tag||"").trim().toUpperCase()===String(selected.equipment_tag||"").trim().toUpperCase()))).map(row=>row.product_id).filter(Boolean));
 const products=(data.products||[]).filter(x=>eligibleIds.has(x.id)&&x.is_active!==false&&(data.balances||[]).some(balance=>balance.product_id===x.id&&Number(balance.quantity_on_hand||0)>0));
 const warehouses=data.warehouses||[];
 const availableIn=(productId,warehouseId)=>Number((data.balances||[]).find(row=>row.product_id===productId&&row.warehouse_id===warehouseId)?.quantity_on_hand||0);
 const warehousesFor=productId=>warehouses.filter(warehouse=>availableIn(productId,warehouse.id)>0);
 const selectScanned=value=>{const raw=String(value||"").trim();let code=raw;try{const url=new URL(raw);code=url.searchParams.get("equipment_tag")||url.searchParams.get("tag")||url.pathname.split("/").filter(Boolean).pop()||raw;}catch{}const normalized=code.trim().toUpperCase();const match=equipment.find(x=>String(x.equipment_tag||"").trim().toUpperCase()===normalized||String(x.id).toUpperCase()===normalized);if(match){setEquipmentId(match.id);setLines([{productId:"",warehouseId:warehouses.length===1?warehouses[0].id:"",quantity:"1",notes:""}]);setMessage("Équipement identifié : "+match.equipment_tag);setScannerOpen(false);}else setMessage("Code non reconnu ou équipement hors affectation Engineering.");};
 const updateLine=(index,key,value)=>setLines(current=>current.map((line,i)=>i===index?{...line,[key]:value}:line));
 useEffect(()=>{if(!equipmentId&&equipment.length===1)setEquipmentId(equipment[0].id);},[equipmentId,equipment]);
 useEffect(()=>{if(warehouses.length===1)setLines(current=>current.map(line=>line.warehouseId?line:{...line,warehouseId:warehouses[0].id}));},[warehouses]);
 async function submit(e){e.preventDefault();setMessage("");const totals=new Map();for(const line of lines){const key=line.productId+"|"+line.warehouseId;totals.set(key,(totals.get(key)||0)+Number(line.quantity||0));}const invalid=lines.some(line=>!line.productId||!line.warehouseId||!(Number(line.quantity)>0)||Number(line.quantity)>availableIn(line.productId,line.warehouseId))||[...totals].some(([key,total])=>{const [productId,warehouseId]=key.split("|");return total>availableIn(productId,warehouseId);});if(!selected||!lines.length||invalid){setMessage("Vérifiez les pièces, les magasins et les quantités : la demande ne peut pas dépasser le stock disponible.");return;}
  setBusy(true);try{await createStockRequest(company,session,{equipment:selected,lines,priority,workOrder,requiredDate,justification});setMessage("Demande envoyée avec succès.");setLines([{productId:"",warehouseId:warehouses.length===1?warehouses[0].id:"",quantity:"1",notes:""}]);setWorkOrder("");setRequiredDate("");setJustification("");await onCreated();}
  catch(e){setMessage(e.message||"Impossible d’envoyer la demande.");}finally{setBusy(false);}
 }
 return <form className="stock-request-form" onSubmit={submit}>
  <div className="stock-form-heading"><span className="stock-form-heading-icon"><StockIcon name="box"/></span><div><h3>Nouvelle demande de pièces</h3><p>Préparez votre demande depuis le stock autorisé</p></div><span className="stock-form-step">DEMANDE</span></div>
  <div className="stock-request-form-grid">
   <label>Équipement affecté<div className="stock-equipment-select"><select required value={equipmentId} onChange={e=>{setEquipmentId(e.target.value);setLines([{productId:"",warehouseId:warehouses.length===1?warehouses[0].id:"",quantity:"1",notes:""}]);}}><option value="">Sélectionner un équipement</option>{equipment.map(x=><option key={x.id} value={x.id}>{x.equipment_tag} · {x.name}</option>)}</select><button type="button" onClick={()=>setScannerOpen(true)}><StockIcon name="scan"/> Scanner QR</button></div></label>
   <label>Priorité<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option></select></label>
   <label>N° OT / intervention<input value={workOrder} onChange={e=>setWorkOrder(e.target.value)} placeholder="Référence OT"/></label>
   <label>Date souhaitée<input type="date" value={requiredDate} onChange={e=>setRequiredDate(e.target.value)}/></label>
   <label className="stock-request-wide">Motif / panne<textarea rows="2" value={justification} onChange={e=>setJustification(e.target.value)}/></label>
  </div>
  {selected&&<p className="stock-selected-equipment">Équipement sélectionné : <strong>{selected.equipment_tag}</strong> · {selected.name}</p>}
  <label>Code équipement / QR<input value={manualTag} onChange={e=>setManualTag(e.target.value)} placeholder="Saisir ou coller un tag équipement"/><button type="button" disabled={!manualTag.trim()} onClick={()=>selectScanned(manualTag)}>Rechercher le code</button></label>
  {scannerOpen&&<EquipmentQrScanner onDetected={selectScanned} onClose={()=>setScannerOpen(false)}/>}
  <div className="stock-request-lines-editor">
   <div className="stock-request-lines-title"><span className="stock-lines-heading"><StockIcon name="box"/> Pièces demandées</span><button className="stock-add-line" type="button" disabled={!selected||!products.length||lines.length>=30} onClick={()=>setLines(current=>[...current,{productId:"",warehouseId:warehouses.length===1?warehouses[0].id:"",quantity:"1",notes:""}])}><StockIcon name="plus"/> Ajouter une pièce</button></div>
   {lines.map((line,index)=><div className="stock-request-line" key={index}>
    <span className="stock-request-line-number"><span className="stock-line-index">{String(index+1).padStart(2,"0")}</span> Pièce {index+1}</span>
    <label>Pièce affectée avec stock<select required value={line.productId} onChange={e=>{const id=e.target.value;updateLine(index,"productId",id);updateLine(index,"warehouseId",warehousesFor(id)[0]?.id||"");}}><option value="">Sélectionner une pièce</option>{products.map(x=><option key={x.id} value={x.id}>{x.sku} · {x.name}{equipmentCompatibleIds.has(x.id)?" · Compatible": " · Affectée à l’unité"}</option>)}</select></label>
    <label>Magasin avec disponibilité<select required value={line.warehouseId} onChange={e=>updateLine(index,"warehouseId",e.target.value)}><option value="">Sélectionner un magasin</option>{warehousesFor(line.productId).map(x=><option key={x.id} value={x.id}>{x.name} · Disponible : {availableIn(line.productId,x.id)}</option>)}</select></label>
    <label>Quantité · Max {line.productId&&line.warehouseId?availableIn(line.productId,line.warehouseId):"—"}<input type="number" min="0.001" max={line.productId&&line.warehouseId?availableIn(line.productId,line.warehouseId):undefined} step="0.001" required value={line.quantity} onChange={e=>updateLine(index,"quantity",e.target.value)}/></label>
    <label>Note<input value={line.notes} onChange={e=>updateLine(index,"notes",e.target.value)} placeholder="Optionnel"/></label>
    {lines.length>1&&<button type="button" onClick={()=>setLines(current=>current.filter((_,i)=>i!==index))}><StockIcon name="trash"/> Supprimer</button>}
   </div>)}
  </div>
  {message&&<p role="status">{message}</p>}
  <button className="primary stock-submit" type="submit" disabled={busy||!equipment.length||!warehouses.length||!products.length}><StockIcon name="send"/>{busy?"Envoi…":"Envoyer la demande"}</button>
  {!equipment.length&&<p>Aucun équipement attribué à ce compte Engineering.</p>}
  {!!equipment.length&&!warehouses.length&&<p>Aucun magasin autorisé dans Gestion Stock Pro.</p>}
  {!!equipment.length&&!!warehouses.length&&!products.length&&<p>Aucune pièce compatible avec cet équipement ou affectée à son unité n’a de stock disponible dans vos magasins autorisés.</p>}
 </form>;
}

export default function StockRelationsPage({requests = false}) {
  const {account} = useStockRelations();
  const load = requests ? readStockRequests : readStockParts;
  const {company, data, error, refresh} = useStockRelationsData(true, load);
  const [query, setQuery] = useState("");
  const [requestUpdates,setRequestUpdates] = useState([]);
  const previousStatuses = useRef(null);

  // Keep the Engineering request tracker fresh while it is open. Stock Pro remains
  // the source of truth for request status; this is read-only polling.
  useEffect(()=>{
    if(!requests || !company)return;
    const timer=window.setInterval(()=>{void refresh();},30000);
    return ()=>window.clearInterval(timer);
  },[requests,company,refresh]);

  useEffect(()=>{
    if(!requests || !data?.headers)return;
    const next=new Map(data.headers.map(row=>[row.id,{status:row.status,number:row.request_number,equipment:row.equipment_tag}]));
    if(previousStatuses.current){
      const changes=[];
      for(const [id,row] of next){
        const before=previousStatuses.current.get(id);
        if(before && before.status!==row.status){
          changes.push({id,number:row.number,equipment:row.equipment,from:before.status,to:row.status});
        }
      }
      if(changes.length)setRequestUpdates(current=>[...changes,...current].slice(0,5));
    }
    previousStatuses.current=next;
  },[requests,data]);

  return <section className="stock-relations-page">
    <header className="pageTitle">
      <div>
        <h2>{requests ? "Demandes de pièces" : "Pièces de rechange"}</h2>
        <p>Gestion Stock Pro · Consultation en direct</p>
      </div>
    </header>
    <div className="stock-relations-card">
      <StockRelationsAccess />
      {company && <>
        <div className="stock-compatibility-actions">
          <label>{requests ? "Rechercher une demande" : "Rechercher une pièce"}
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <button className="stock-refresh-button" type="button" onClick={refresh}><StockIcon name="refresh"/> Actualiser</button>

        </div>
        {!data && !error && <p role="status">Chargement des données Gestion Stock Pro…</p>}
        {error && <p className="formError" role="alert">{error}</p>}
        {requests && data?.notifications?.length>0 && <div className="stock-request-live-updates" aria-label="Notifications Gestion Stock Pro">
          <div><strong>Notifications Stock Pro ({data.notifications.filter(item=>!item.is_read).length} non lues)</strong><span>Décisions et mises à jour de vos demandes</span></div>
          <ul>{data.notifications.slice(0,8).map(item=><li key={item.id}>
            <strong>{item.title}</strong> · {item.message}
            {!item.is_read&&<button type="button" onClick={async()=>{try{await markStockRequestNotificationRead(company,account.session,item.id);await refresh();}catch(e){setRequestUpdates(current=>[{id:item.id,number:"Notification",equipment:"",from:"",to:e.message},...current].slice(0,5));}}}>Marquer comme lue</button>}
          </li>)}</ul>
        </div>}
        {requests && requestUpdates.length>0 && <div className="stock-request-live-updates" role="status" aria-live="polite">
          <div><strong>Mises à jour des demandes</strong><span>Les statuts ont changé dans Gestion Stock Pro.</span></div>
          <ul>{requestUpdates.map((item,index)=><li key={item.id+item.to+index}><strong>{item.number||"Demande"}</strong> · {item.equipment||"Équipement"} · {requestStatuses[item.from]||item.from} → <strong>{requestStatuses[item.to]||item.to}</strong></li>)}</ul>
          <button type="button" onClick={()=>setRequestUpdates([])}>Effacer</button>
        </div>}
        {data && requests && account?.permissions?.some(p=>p.module_key==="requests"&&p.can_create===true) && <StockRequestForm company={company} session={account.session} data={data} onCreated={refresh}/> }
        {data && (requests ? <RequestsTable data={data} query={query} /> : <PartsTable data={data} query={query} />)}
      </>}
    </div>
  </section>;
}
