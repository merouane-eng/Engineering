import { stockRelationsTestHost } from "./stockRelations.js";

const origin = "https://kguywkmfiddztkpotmbo.supabase.co";
const key = import.meta.env.VITE_STOCK_RELATIONS_SUPABASE_KEY;
const pageSize = 200;
const previewHosts = (import.meta.env.VITE_STOCK_RELATIONS_ALLOWED_HOSTS || "").split(",").map(x=>x.trim()).filter(Boolean);
export const stockRelationsEnabled = stockRelationsTestHost(window.location.hostname, previewHosts) && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key || "");
export class StockRelationsSessionExpired extends Error {}

function validId(id){return typeof id==="string"&&/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);}
async function request(path,{session,body,signal,method}={}){
  if(!stockRelationsEnabled)throw new Error("Connexion Gestion Stock Pro indisponible.");
  if(session&&session.expiresAt<=Date.now())throw new StockRelationsSessionExpired();
  const response=await fetch(origin+path,{method:method||(body?"POST":"GET"),headers:{apikey:key,...(session?{Authorization:"Bearer "+session.token}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal});
  if(session&&response.status===401)throw new StockRelationsSessionExpired();
  if(!response.ok){const payload=await response.json().catch(()=>({}));throw new Error(payload.message||payload.error||"Gestion Stock Pro ne répond pas. Réessaie dans quelques instants.");}
  return response.json();
}
async function list(table,filters,session,signal,orderBy="id.asc"){
  const rows=[];
  for(let offset=0;;offset+=pageSize){const params=new URLSearchParams({...filters,...(orderBy?{order:orderBy}:{}),limit:pageSize,offset});const page=await request("/rest/v1/"+table+"?"+params,{session,signal});if(!Array.isArray(page))throw new Error("Réponse Gestion Stock Pro invalide.");rows.push(...page);if(page.length<pageSize)return rows;}
}
async function fetchIds(table,column,ids,filters,session,signal,orderBy="id.asc"){
  const unique=[...new Set((ids||[]).filter(validId))],rows=[];
  for(let i=0;i<unique.length;i+=50){const part=unique.slice(i,i+50);rows.push(...await list(table,{...filters,[column]:"in.("+part.join(",")+")"},session,signal,orderBy));}
  return rows;
}
export async function connectStockRelations(signal){
  const engineeringToken=localStorage.getItem("engineering_token");
  if(!engineeringToken)throw new Error("Session Engineering absente. Reconnectez-vous.");
  const exchangeResponse=await fetch("/api/stock/sso",{method:"POST",headers:{Authorization:"Bearer "+engineeringToken,"Content-Type":"application/json"},body:"{}",cache:"no-store",credentials:"same-origin",signal});
  const exchange=await exchangeResponse.json().catch(()=>({}));
  if(!exchangeResponse.ok||!exchange.token_hash)throw new Error(exchange.error||"Connexion unique Gestion Stock Pro refusée.");
  const auth=await request("/auth/v1/verify",{body:{type:exchange.verification_type||"magiclink",token_hash:exchange.token_hash},signal});
  if(typeof auth?.access_token!=="string"||!validId(auth?.user?.id)||!Number.isFinite(auth.expires_in)||auth.expires_in<=0)throw new Error("Session Gestion Stock Pro invalide.");
  return {session:{token:auth.access_token,expiresAt:Date.now()+auth.expires_in*1000,userId:auth.user.id,userEmail:auth.user.email||"" ,equipmentTags:Array.isArray(exchange.equipment_tags)?exchange.equipment_tags:[],warehouseIds:Array.isArray(exchange.warehouse_ids)?exchange.warehouse_ids:[]},companies:[{id:exchange.company_id,name:"SOPHAL"}],permissions:exchange.permissions||[],equipmentTags:exchange.equipment_tags||[],warehouseIds:exchange.warehouse_ids||[]};
}
export function readStockEquipment(company,session,signal){
  if(!validId(company))throw new Error("Entreprise Gestion Stock Pro invalide.");
  return list("org_equipment",{select:"id,equipment_tag,name,site_id,unit_id,service_id,status",company_id:"eq."+company,status:"eq.active"},session,signal).then(rows=>{const tags=new Set(session?.equipmentTags||[]);return rows.filter(x=>tags.has(x.equipment_tag));});
}
export function readStockCompatibilities(company,session,signal){
  if(!validId(company))throw new Error("Entreprise Gestion Stock Pro invalide.");
  return list("spare_part_equipment_compatibility",{company_id:"eq."+company,select:"id,equipment_id,equipment_tag,equipment_name,product_id,part_designation,part_reference,oem_reference,quantity_per_equipment,is_critical,unit_of_measure"},session,signal).then(rows=>{const tags=new Set(session?.equipmentTags||[]);return rows.filter(x=>tags.has(x.equipment_tag));});
}
export function readStockProducts(company,ids,session,signal){return fetchIds("products","id",ids,{company_id:"eq."+company,select:"id,sku,name,unit,is_active"},session,signal);}
export async function readStockUnitAssignments(company,productIds,unitIds,session,signal){
  if(!productIds.length||!unitIds.length)return [];
  return fetchIds("spare_part_unit_assignments","product_id",productIds,{company_id:"eq."+company,unit_id:"in.("+[...new Set(unitIds.filter(validId))].join(",")+")",select:"product_id,unit_id"},session,signal);
}
async function readAllAssignedUnitProducts(company,unitIds,session,signal){
  const units=[...new Set((unitIds||[]).filter(validId))];
  if(!units.length)return [];
  const rows=[];
  for(let i=0;i<units.length;i+=50){
    rows.push(...await list("spare_part_unit_assignments",{company_id:"eq."+company,unit_id:"in.("+units.slice(i,i+50).join(",")+")",select:"product_id,unit_id"},session,signal,null));
  }
  return rows;
}
export async function readStockWarehouses(company,session,signal){
  const ids=session?.warehouseIds||[];
  if(!ids.length)return [];
  return fetchIds("warehouses","id",ids,{company_id:"eq."+company,select:"id,name,site_id,service_id,unit_id,equipment_id"},session,signal);
}
export async function readStockParts(company,session,signal){
  const [equipment,compatibility,allDetails,warehouses]=await Promise.all([
    readStockEquipment(company,session,signal),
    readStockCompatibilities(company,session,signal),
    list("spare_part_details",{company_id:"eq."+company,is_active:"eq.true",select:"id,product_id,part_number,manufacturer,manufacturer_reference,criticality,unit_of_measure,warehouse_id,unit_id"},session,signal),
    readStockWarehouses(company,session,signal)
  ]);
  const unitIds=equipment.map(x=>x.unit_id).filter(Boolean);
  const unitAssignments=await readAllAssignedUnitProducts(company,unitIds,session,signal);
  const allowedProducts=new Set([
    ...compatibility.map(x=>x.product_id).filter(Boolean),
    ...unitAssignments.map(x=>x.product_id).filter(Boolean)
  ]);
  const details=allDetails.filter(x=>allowedProducts.has(x.product_id));
  const productIds=[...new Set([...details.map(x=>x.product_id),...allowedProducts])];
  const products=await readStockProducts(company,productIds,session,signal);
  const balances=productIds.length&&warehouses.length?await fetchIds("stock_balances","product_id",productIds,{company_id:"eq."+company,warehouse_id:"in.("+warehouses.map(x=>x.id).join(",")+")",select:"product_id,warehouse_id,quantity_on_hand"},session,signal,null):[];
  return {details,products,compatibility,equipment,warehouses,unitAssignments,balances};
}
export async function readStockRequests(company,session,signal){
  const relation={company_id:"eq."+company};
  const notifications=session?.userId?await list("notifications",{company_id:"eq."+company,recipient_user_id:"eq."+session.userId,entity_type:"eq.spare_part_request",select:"id,title,message,notification_type,entity_id,is_read,created_at"},session,signal,"created_at.desc"):[];
  const [rawHeaders,warehouses,equipment,compatibility]=await Promise.all([
    list("spare_part_requests",{...relation,select:"id,request_number,work_order_reference,equipment_tag,equipment_id,site_id,unit_id,service_id,priority,required_date,status,created_at"},session,signal),
    readStockWarehouses(company,session,signal),
    readStockEquipment(company,session,signal),
    readStockCompatibilities(company,session,signal)
  ]);
  const visibleTags=new Set(session?.equipmentTags||[]);
  const headers=rawHeaders.filter(x=>visibleTags.has(x.equipment_tag));
  const items=await fetchIds("spare_part_request_items","request_id",headers.map(x=>x.id),{...relation,select:"id,request_id,product_id,warehouse_id,requested_quantity,approved_quantity,issued_quantity"},session,signal);
  const unitIds=[...new Set(equipment.map(x=>x.unit_id).filter(validId))];
  const unitAssignments=await readAllAssignedUnitProducts(company,unitIds,session,signal);
  const productIds=[...new Set([...items.map(x=>x.product_id),...unitAssignments.map(x=>x.product_id),...compatibility.map(x=>x.product_id)].filter(validId))];
  const [products,balances]=await Promise.all([
    readStockProducts(company,productIds,session,signal),
    productIds.length&&warehouses.length?fetchIds("stock_balances","product_id",productIds,{company_id:"eq."+company,warehouse_id:"in.("+warehouses.map(x=>x.id).join(",")+")",select:"product_id,warehouse_id,quantity_on_hand"},session,signal,null):Promise.resolve([])
  ]);
  return {headers,items,products,warehouses,equipment,compatibility,unitAssignments,balances,notifications};
}
export async function markStockRequestNotificationRead(company,session,id,signal){
  if(!validId(id)||!validId(company))throw new Error("Notification invalide.");
  return request("/rest/v1/notifications?id=eq."+encodeURIComponent(id)+"&company_id=eq."+encodeURIComponent(company)+"&recipient_user_id=eq."+encodeURIComponent(session.userId),{session,signal,method:"PATCH",body:{is_read:true}});
}
export async function createStockRequest(company,session,input,signal){
  const equipment=input.equipment,lines=Array.isArray(input.lines)?input.lines:[];
  if(!equipment||!(session?.equipmentTags||[]).includes(equipment.equipment_tag))throw new Error("Équipement hors affectation Engineering.");
  if(!lines.length||lines.length>30)throw new Error("Ajoutez au moins une ligne de pièce (maximum 30).");
  if(lines.some(line=>!validId(line.productId)||!validId(line.warehouseId)||!(Number(line.quantity)>0)||(session?.warehouseIds||[]).indexOf(line.warehouseId)<0))throw new Error("Une ligne contient une pièce, un magasin ou une quantité invalide.");
  const number="DP-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+Math.random().toString(36).slice(2,7).toUpperCase();
  return request("/rest/v1/rpc/create_spare_part_issue_request",{session,signal,body:{
    p_company_id:company,p_request_number:number,
    p_lines:lines.map(line=>({product_id:line.productId,warehouse_id:line.warehouseId,quantity:Number(line.quantity),notes:line.notes||null})),
    p_requested_for:"Engineering · "+(session.userEmail||"Utilisateur"),
    p_requested_for_user_id:session.userId,p_department:null,
    p_work_order_reference:input.workOrder||null,p_equipment_tag:equipment.equipment_tag,
    p_priority:input.priority||"normal",p_required_date:input.requiredDate||null,p_justification:input.justification||null,
    p_site_id:equipment.site_id||null,p_unit_id:equipment.unit_id||null,p_service_id:equipment.service_id||null,
    p_department_id:null,p_equipment_id:equipment.id
  }});
}
