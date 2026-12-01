import { createClient } from "@supabase/supabase-js";

import { supportsStockProTest } from "../../../client/src/stockProAvailability.js";

export const STOCK_SCHEMA = "stock_pro";
export const isSupabaseConfigured = supportsStockProTest(window.location.hostname) &&
  import.meta.env.VITE_STOCK_PRO_ENGINEERING_AUTH === "1";

function sessionToken() {
  return localStorage.getItem("engineering_token");
}

type StockUser = {id: string; email: string; is_anonymous: false; app_metadata: Record<string, unknown>};
let session: {token: string; user: Promise<StockUser>} | undefined;

function readEngineeringStockUser() {
  const token = sessionToken();
  if (!token) return Promise.resolve(null);
  if (session?.token === token) return session.user;
  const user = fetch("/api/stock-pro/session", {
    headers: {Authorization: "Bearer " + token}, cache: "no-store"
  }).then(async response => {
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.id) throw new Error(body?.error || "La session Stock Pro ne peut pas être vérifiée.");
    return {id: body.id, email: body.name, is_anonymous: false as const, app_metadata: {}};
  });
  session = {token, user};
  void user.catch(() => { if (session?.user === user) session = undefined; });
  return user;
}

const stockFetch: typeof fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!url.pathname.startsWith("/rest/v1/")) {
    return Promise.resolve(Response.json({message: "Ce service n’est pas activé sur la copie TEST."}, {status: 501}));
  }
  const headers = new Headers(init?.headers);
  headers.delete("apikey");
  headers.delete("Authorization");
  const token = sessionToken();
  if (token) headers.set("Authorization", "Bearer " + token);
  return fetch("/api/stock-pro/data/" + url.pathname.slice("/rest/v1/".length) + url.search, {...init, headers});
};

export const supabase = isSupabaseConfigured
  ? createClient(window.location.origin, "engineering-stock-gateway", {
      db: {schema: STOCK_SCHEMA},
      auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
      global: {fetch: stockFetch}
    })
  : null;

export async function stockUser() {
  try {
    return {data: {user: await readEngineeringStockUser()}, error: null};
  } catch (error) {
    return {data: {user: null}, error: error instanceof Error ? error : new Error("Session Engineering indisponible.")};
  }
}

export type CompanyRole = "owner" | "admin" | "manager" | "warehouse" | "sales" | "viewer" | "staff";

export interface Company {
  id: string;
  name: string;
  currency_code: string;
  legal_name?: string | null;
  tax_number?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string;
  brand_display_name?: string | null;
  brand_logo_url?: string | null;
  brand_primary_color?: string;
  brand_secondary_color?: string;
  brand_accent_color?: string;
  custom_domain?: string | null;
  custom_domain_status?: "not_configured" | "pending" | "verified";
}

export interface Product {
  id: string;
  company_id: string;
  sku: string;
  barcode: string | null;
  name: string;
  unit: string;
  purchase_price: number;
  min_stock: number;
  category_id?: string | null;
  is_active: boolean;
  created_at: string;
}