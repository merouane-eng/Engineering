import { stockRelationsTestHost } from "./stockRelations.js";

const origin = "https://kguywkmfiddztkpotmbo.supabase.co";
const key = import.meta.env.VITE_STOCK_RELATIONS_SUPABASE_KEY;
const pageSize = 200;

export const stockRelationsEnabled = stockRelationsTestHost(window.location.hostname) &&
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

async function fetchByIds(table, ids, filters, session, signal) {
  const unique = [...new Set(ids.filter(validId))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 50) {
    const idsForPage = unique.slice(i, i + 50);
    rows.push(...await list(table, {...filters, id: "in.(" + idsForPage.join(",") + ")"}, session, signal));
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
    company_id: "eq." + company, is_active: "eq.true", status: "eq.active"
  }, session, signal);
}

export async function readStockCompatibility(company, equipment, session, signal) {
  if (!validId(company) || !validId(equipment)) throw new Error("Équipement Gestion Stock Pro invalide.");
  const companyFilter = {company_id: "eq." + company};
  const compatibilities = await list("spare_part_equipment_compatibility", {
    ...companyFilter,
    select: "id,product_id,part_designation,part_reference,oem_reference,quantity_per_equipment,is_critical,unit_of_measure",
    equipment_id: "eq." + equipment
  }, session, signal);
  const products = await fetchByIds("products", compatibilities.map(row => row.product_id), {
    ...companyFilter, select: "id,sku,name,unit,is_active"
  }, session, signal);
  return {compatibilities, products};
}
