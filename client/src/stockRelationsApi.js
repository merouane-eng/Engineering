import { stockRelationsTestHost } from "./stockRelations.js";

const origin = "https://kguywkmfiddztkpotmbo.supabase.co";
const key = import.meta.env.VITE_STOCK_RELATIONS_SUPABASE_KEY;
const pageSize = 200;

const previewHosts = (import.meta.env.VITE_STOCK_RELATIONS_ALLOWED_HOSTS || "")
  .split(",")
  .map(host => host.trim())
  .filter(Boolean);

export const stockRelationsEnabled = stockRelationsTestHost(window.location.hostname, previewHosts) &&
  /^sb_publishable_[A-Za-z0-9_-]+$/.test(key || "");

export class StockRelationsSessionExpired extends Error {}

function validId(id) {
  return typeof id === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);
}

async function request(path, {session, body, signal} = {}) {
  if (!stockRelationsEnabled) throw new Error("Connexion Gestion Stock Pro indisponible.");
  if (session && session.expiresAt <= Date.now()) throw new StockRelationsSessionExpired();
  const response = await fetch(origin + path, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: key,
      ...(session ? {Authorization: "Bearer " + session.token} : {}),
      ...(body ? {"Content-Type": "application/json"} : {})
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal
  });
  if (session && response.status === 401) throw new StockRelationsSessionExpired();
  if (!response.ok) {
    if (body && [400, 401, 422].includes(response.status)) throw new Error("Identifiants Gestion Stock Pro refusés.");
    if (response.status === 403) throw new Error("Ce compte Gestion Stock Pro n’a pas accès à ces données.");
    throw new Error("Gestion Stock Pro ne répond pas. Réessaie dans quelques instants.");
  }
  return response.json();
}

async function list(table, filters, session, signal) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const params = new URLSearchParams({...filters, order: "id.asc", limit: pageSize, offset});
    const page = await request("/rest/v1/" + table + "?" + params, {session, signal});
    if (!Array.isArray(page)) throw new Error("Réponse Gestion Stock Pro invalide.");
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

function fetchByIds(table, ids, filters, session, signal) {
  return fetchByIdsForColumn(table, "id", ids, filters, session, signal);
}

async function fetchByIdsForColumn(table, column, ids, filters, session, signal) {
  const unique = [...new Set(ids.filter(validId))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 50) {
    const idsForPage = unique.slice(i, i + 50);
    rows.push(...await list(table, {...filters, [column]: "in.(" + idsForPage.join(",") + ")"}, session, signal));
  }
  return rows;
}

export async function connectStockRelations(email, password, signal) {
  const value = await request("/auth/v1/token?grant_type=password", {body: {email, password}, signal});
  if (typeof value?.access_token !== "string" || !validId(value?.user?.id) || !Number.isFinite(value.expires_in) || value.expires_in <= 0) {
    throw new Error("Session Gestion Stock Pro invalide.");
  }
  const session = {token: value.access_token, expiresAt: Date.now() + value.expires_in * 1000};
  const memberships = await list("company_members", {
    select: "id,company_id", user_id: "eq." + value.user.id, is_active: "eq.true"
  }, session, signal);
  const companies = await fetchByIds("companies", memberships.map(row => row.company_id), {select: "id,name"}, session, signal);
  return {session, companies};
}

export function readStockEquipment(company, session, signal) {
  if (!validId(company)) throw new Error("Entreprise Gestion Stock Pro invalide.");
  return list("org_equipment", {
    select: "id,equipment_tag,name",
    company_id: "eq." + company
  }, session, signal);
}

export function readStockCompatibilities(company, session, signal) {
  if (!validId(company)) throw new Error("Entreprise Gestion Stock Pro invalide.");
  return list("spare_part_equipment_compatibility", {
    company_id: "eq." + company,
    select: "id,equipment_id,equipment_tag,equipment_name,product_id,part_designation,part_reference,oem_reference,quantity_per_equipment,is_critical,unit_of_measure"
  }, session, signal);
}

export function readStockProducts(company, ids, session, signal) {
  return fetchByIds("products", ids, {
    company_id: "eq." + company, select: "id,sku,name,unit,is_active"
  }, session, signal);
}

export async function readStockParts(company, session, signal) {
  const [details, compatibility] = await Promise.all([
    list("spare_part_details", {
      company_id: "eq." + company, is_active: "eq.true",
      select: "id,product_id,part_number,manufacturer,manufacturer_reference,criticality,unit_of_measure"
    }, session, signal),
    readStockCompatibilities(company, session, signal)
  ]);
  const products = await readStockProducts(company, details.map(row => row.product_id), session, signal);
  return {details, products, compatibility};
}

export async function readStockRequests(company, session, signal) {
  const relation = {company_id: "eq." + company};
  const headers = await list("spare_part_requests", {
    ...relation,
    select: "id,request_number,work_order_reference,equipment_tag,priority,required_date,status,created_at"
  }, session, signal);
  const items = await fetchByIdsForColumn("spare_part_request_items", "request_id", headers.map(row => row.id), {
    ...relation, select: "id,request_id,product_id,warehouse_id,requested_quantity,approved_quantity,issued_quantity"
  }, session, signal);
  const [products, warehouses] = await Promise.all([
    readStockProducts(company, items.map(row => row.product_id), session, signal),
    fetchByIds("warehouses", items.map(row => row.warehouse_id), {...relation, select: "id,name"}, session, signal)
  ]);
  return {headers, items, products, warehouses};
}
