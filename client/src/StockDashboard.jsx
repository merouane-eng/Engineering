import React,{useCallback} from "react";
import {Activity,Boxes,Warehouse,Factory,ClipboardList,Bell,RefreshCw,ArrowUpRight,PackageSearch,AlertCircle,CheckCircle2,Clock3} from "lucide-react";
import {readStockParts,readStockRequests} from "./stockRelationsApi.js";
import {useStockRelations,useStockRelationsData,StockRelationsAccess} from "./StockRelationsSession.jsx";
import {permissionAllowed} from "./accessPolicy.js";
import "./stockCompatibility.css";

const pendingStates=new Set(["pending","submitted","approved","prepared"]);
const statusLabel={pending:"En attente",submitted:"Soumise",approved:"Approuvée",prepared:"Préparée",issued:"Sortie",partially_issued:"Sortie partielle",fulfilled:"Terminée",completed:"Terminée",rejected:"Refusée",cancelled:"Annulée",canceled:"Annulée"};
const number=value=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(value)||0);
const date=value=>value?new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(value)):"—";

export default function StockDashboard({user}){
 const {account,company,signingIn,error:sessionError,reconnect}=useStockRelations();
 const canParts=permissionAllowed(user,"stockParts","view");
 const canRequests=permissionAllowed(user,"stockRequests","view");
 const load=useCallback(async(c,s,signal)=>{
  const [parts,requests]=await Promise.all([
   canParts?readStockParts(c,s,signal):Promise.resolve(null),
   canRequests?readStockRequests(c,s,signal):Promise.resolve(null)
  ]);
  return {parts,requests};
 },[canParts,canRequests]);
 const {data,error,refresh}=useStockRelationsData(true,load);
 const products=new Map([...(data?.parts?.products||[]),...(data?.requests?.products||[])].map(x=>[x.id,x]));
 const balances=data?.parts?.balances||data?.requests?.balances||[];
 const stockedProducts=new Set(balances.filter(row=>Number(row.quantity_on_hand)>0).map(row=>row.product_id)).size;
 const requests=data?.requests?.headers||[];
 const pending=requests.filter(row=>pendingStates.has(String(row.status||"").toLowerCase()));
 const notifications=data?.requests?.notifications||[];
 const unread=notifications.filter(row=>!row.is_read).length;
 const warehouses=data?.parts?.warehouses||data?.requests?.warehouses||[];
 const equipment=data?.parts?.equipment||data?.requests?.equipment||[];
 const recent=[...requests].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,7);
 const stats=[
  {label:"Références accessibles",value:products.size,detail:"Catalogue autorisé",Icon:Boxes,tone:"blue"},
  {label:"Références avec stock",value:stockedProducts,detail:"Au moins une quantité positive",Icon:PackageSearch,tone:"green"},
  {label:"Magasins autorisés",value:warehouses.length,detail:"Selon vos affectations",Icon:Warehouse,tone:"violet"},
  {label:"Équipements suivis",value:equipment.length,detail:"Périmètre Engineering",Icon:Factory,tone:"cyan"},
  ...(canRequests?[{label:"Demandes à traiter",value:pending.length,detail:"Demandes visibles",Icon:ClipboardList,tone:"orange"},{label:"Notifications non lues",value:unread,detail:"Votre compte Stock Pro",Icon:Bell,tone:"pink"}]:[])
 ];
 return <div className="stock-dashboard">
  <section className="stock-dashboard-hero">
   <div><span className="stock-dashboard-eyebrow">ENGINEERING · SOPHAL</span><h1>Dashboard Stock</h1><p>Vue consolidée du stock, des magasins et des demandes de pièces selon vos autorisations.</p><div className="stock-dashboard-meta"><span><Activity/> Synchronisé avec Gestion Stock Pro</span><span><Clock3/> Données en direct à l’actualisation</span></div></div>
   <div className="stock-dashboard-hero-icon"><Boxes/></div>
  </section>
  {!account?<section className="stock-dashboard-connect"><StockRelationsAccess/><button type="button" onClick={reconnect} disabled={signingIn}>Réessayer la connexion</button></section>:<>
   <div className="stock-dashboard-toolbar"><div><strong>Indicateurs du périmètre autorisé</strong><small>{warehouses.length} magasin(s) · {equipment.length} équipement(s)</small></div><button type="button" onClick={refresh}><RefreshCw/> Actualiser</button></div>
   {error&&<div className="stock-dashboard-error" role="alert"><AlertCircle/>{error}</div>}
   <section className="stock-dashboard-kpis">{stats.map(({label,value,detail,Icon,tone})=><article key={label}><span className={"stock-dashboard-kpi-icon "+tone}><Icon/></span><strong>{data?value:"—"}</strong><span>{label}</span><small>{detail}</small></article>)}</section>
   <section className="stock-dashboard-panels">
    <article className="stock-dashboard-panel"><header><div><span>ACTIVITÉ RÉCENTE</span><h2>Dernières demandes</h2></div><ClipboardList/></header>
     {canRequests?(recent.length?<div className="stock-dashboard-requests">{recent.map(row=><div className="stock-dashboard-request" key={row.id}><span className="stock-dashboard-request-mark"><PackageSearch/></span><div><strong>{row.request_number||"Demande de pièces"}</strong><small>{row.equipment_tag||"Équipement"} · {date(row.created_at)}</small></div><span className={"stock-dashboard-status status-"+String(row.status||"pending").toLowerCase()}>{statusLabel[String(row.status||"").toLowerCase()]||row.status||"—"}</span></div>)}</div>:<p className="stock-dashboard-empty">Aucune demande visible pour votre périmètre.</p>):<p className="stock-dashboard-empty">Le module des demandes n’est pas autorisé pour ce compte.</p>}
    </article>
    <article className="stock-dashboard-panel"><header><div><span>ACCÈS & PÉRIMÈTRE</span><h2>Vos magasins</h2></div><Warehouse/></header>
     {warehouses.length?<div className="stock-dashboard-warehouse-list">{warehouses.map(w=><div key={w.id}><span><Warehouse/></span><strong>{w.name||"Magasin"}</strong><small>{[w.site_id,w.service_id,w.unit_id].filter(Boolean).length? "Affectation configurée":"Périmètre magasin"}</small></div>)}</div>:<p className="stock-dashboard-empty">Aucun magasin autorisé. Demandez à un administrateur de configurer vos accès.</p>}
    </article>
   </section>
   <section className="stock-dashboard-footnote"><CheckCircle2/><span>Les chiffres affichés sont limités aux équipements, magasins et données accessibles à votre compte Engineering. Aucun mouvement de stock n’est effectué par ce tableau de bord.</span></section>
  </>}
 </div>;
}
