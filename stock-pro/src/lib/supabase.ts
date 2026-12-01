import { createClient } from "@supabase/supabase-js";

import { supportsStockProTest } from "../../../client/src/stockProAvailability.js";

const destination = "https://ceetfduiikmnbahpmxbp.supabase.co";
const supabaseUrl = import.meta.env.VITE_STOCK_PRO_SUPABASE_URL?.trim().replace(/\/$/, "");
const supabaseKey = import.meta.env.VITE_STOCK_PRO_SUPABASE_PUBLISHABLE_KEY?.trim();
export const STOCK_SCHEMA = "stock_pro";

export const isSupabaseConfigured = supportsStockProTest(window.location.hostname) &&
  supabaseUrl === destination && /^sb_publishable_[A-Za-z0-9_-]+$/.test(supabaseKey ?? "");

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      db: {schema: STOCK_SCHEMA},
      auth: {
        storageKey: "engineering-stock-pro-auth",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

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