import express from "express";

export const SOPHAL_COMPANY_ID = "496c6d2b-df22-4859-af96-48196b0a39c3";
export const STOCK_MODULES = [
  "categories", "dashboard", "equipment", "inventory", "locations", "lots",
  "organization", "products", "projects", "reports", "requests", "settings",
  "spareParts", "stock", "suppliers", "transfers", "users", "warehouses"
];
export const STOCK_ACTIONS = [
  "can_view", "can_create", "can_edit", "can_delete", "can_approve",
  "can_issue", "can_receive", "can_transfer", "can_inventory"
];

const STOCK_URL = "https://kguywkmfiddztkpotmbo.supabase.co";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizePermissions(value) {
  const result = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const moduleKey of STOCK_MODULES) {
    const raw = value[moduleKey];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const actions = {};
    for (const action of STOCK_ACTIONS) actions[action] = raw[action] === true;
    if (STOCK_ACTIONS.some(action => actions[action])) result[moduleKey] = actions;
  }
  return result;
}

function adminRequest(baseUrl, key, table, options = {}) {
  if (!baseUrl || !key) throw new Error("STOCK_ACCESS_STORE_NOT_CONFIGURED");
  const query = options.query || "";
  return fetch(`${baseUrl.replace(/\/$/, "")}/rest/v1/${table}${query}`, {
    method: options.method || "GET",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...(options.prefer ? { Prefer: options.prefer } : {})
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  }).then(async response => {
    const body = await response.text();
    if (!response.ok) throw new Error(body || `Supabase HTTP ${response.status}`);
    return body ? JSON.parse(body) : null;
  });
}

export function registerStockAccessRoutes(app, { requireAuth, requireModule, supabaseRequest }) {
  const router = express.Router();
  const engineeringUrl = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const engineeringServiceKey = process.env.ENGINEERING_DB_SERVICE_ROLE_KEY || "";
  const stockServiceKey = process.env.STOCK_PRO_SERVICE_ROLE_KEY || "";

  const requireAdmin = [requireAuth, requireModule("parametres")];
  const engineeringStore = (table, options) =>
    adminRequest(engineeringUrl, engineeringServiceKey, table, options);

  router.get("/users", ...requireAdmin, async (_req, res) => {
    try {
      if (!engineeringServiceKey) {
        return res.status(503).json({
          error: "Le stockage durable des affectations n'est pas configuré.",
          code: "ENGINEERING_STOCK_ACCESS_STORE_NOT_CONFIGURED"
        });
      }
      const [employees, assignments] = await Promise.all([
        supabaseRequest("effectif", {
          query: "?select=id,username,nom,prenom,fonction,actif&order=nom.asc,prenom.asc"
        }),
        engineeringStore("engineering_stock_access", {
          query: "?select=engineering_user_id,engineering_username,enabled,stock_auth_user_id,permissions,warehouse_ids,updated_at"
        })
      ]);
      const byId = new Map(assignments.map(row => [String(row.engineering_user_id), row]));
      res.set("Cache-Control", "no-store").json(employees.map(employee => {
        const assignment = byId.get(String(employee.id));
        return {
          ...employee,
          stockAccess: assignment ? {
            enabled: assignment.enabled === true,
            identityLinked: Boolean(assignment.stock_auth_user_id),
            permissions: normalizePermissions(assignment.permissions),
            warehouseIds: Array.isArray(assignment.warehouse_ids) ? assignment.warehouse_ids : [],
            updatedAt: assignment.updated_at || null
          } : {
            enabled: false, identityLinked: false, permissions: {}, warehouseIds: [], updatedAt: null
          }
        };
      }));
    } catch (error) {
      res.status(503).json({ error: "Impossible de charger les affectations Gestion Stock Pro.", detail: error.message });
    }
  });

  router.get("/warehouses", ...requireAdmin, async (_req, res) => {
    try {
      if (!stockServiceKey) {
        return res.status(503).json({
          error: "La connexion de lecture des dépôts SOPHAL n'est pas configurée.",
          code: "STOCK_PRO_READ_KEY_NOT_CONFIGURED"
        });
      }
      const rows = await adminRequest(STOCK_URL, stockServiceKey, "warehouses", {
        query: `?select=id,code,name,unit_id,service_id,department_id,equipment_id&company_id=eq.${SOPHAL_COMPANY_ID}&is_active=eq.true&order=name.asc`
      });
      res.set("Cache-Control", "no-store").json(rows);
    } catch (error) {
      res.status(503).json({ error: "Impossible de charger les dépôts SOPHAL.", detail: error.message });
    }
  });

  router.put("/users/:id", ...requireAdmin, async (req, res) => {
    try {
      if (!engineeringServiceKey) {
        return res.status(503).json({
          error: "Le stockage durable des affectations n'est pas configuré.",
          code: "ENGINEERING_STOCK_ACCESS_STORE_NOT_CONFIGURED"
        });
      }
      const id = String(req.params.id || "").trim();
      if (!id || id.length > 128) return res.status(400).json({ error: "Identifiant utilisateur invalide." });
      const employees = await supabaseRequest("effectif", {
        query: `?select=id,username&id=eq.${encodeURIComponent(id)}&limit=1`
      });
      const employee = employees[0];
      if (!employee) return res.status(404).json({ error: "Utilisateur Engineering introuvable." });
      const enabled = req.body?.enabled === true;
      const permissions = normalizePermissions(req.body?.permissions);
      const warehouseIds = Array.isArray(req.body?.warehouseIds)
        ? [...new Set(req.body.warehouseIds.map(String).filter(value => UUID_RE.test(value)))]
        : [];
      if (Array.isArray(req.body?.warehouseIds) && warehouseIds.length !== req.body.warehouseIds.length) {
        return res.status(400).json({ error: "Un ou plusieurs identifiants de dépôt sont invalides." });
      }
      if (enabled && warehouseIds.length) {
        if (!stockServiceKey) {
          return res.status(503).json({ error: "La validation des dépôts SOPHAL n'est pas configurée.", code: "STOCK_PRO_READ_KEY_NOT_CONFIGURED" });
        }
        const verifiedWarehouses = await adminRequest(STOCK_URL, stockServiceKey, "warehouses", {
          query: `?select=id&company_id=eq.${SOPHAL_COMPANY_ID}&is_active=eq.true&id=in.(${warehouseIds.join(",")})`
        });
        const verifiedIds = new Set(verifiedWarehouses.map(row => String(row.id)));
        if (verifiedIds.size !== warehouseIds.length || warehouseIds.some(id => !verifiedIds.has(id))) {
          return res.status(400).json({ error: "Un dépôt n'appartient pas à SOPHAL ou n'est plus actif." });
        }
      }
      if (enabled && (!Object.values(permissions).some(actions => actions.can_view) || warehouseIds.length === 0)) {
        return res.status(400).json({ error: "Pour activer l'accès, attribuez au minimum Voir sur un module et au moins un dépôt SOPHAL." });
      }
      const payload = {
        engineering_user_id: String(employee.id),
        engineering_username: String(employee.username || ""),
        company_id: SOPHAL_COMPANY_ID,
        enabled,
        permissions,
        warehouse_ids: warehouseIds,
        updated_by: String(req.user.username || req.user.id || "admin"),
        updated_at: new Date().toISOString()
      };
      const saved = await engineeringStore("engineering_stock_access", {
        method: "POST",
        query: "?on_conflict=engineering_user_id",
        prefer: "resolution=merge-duplicates,return=representation",
        body: [payload]
      });
      res.set("Cache-Control", "no-store").json({
        ok: true,
        enabled,
        identityLinked: false,
        effective: false,
        status: "identity_mapping_required",
        assignment: saved?.[0] || payload
      });
    } catch (error) {
      res.status(503).json({ error: "Enregistrement des affectations impossible.", detail: error.message });
    }
  });

  app.use("/api/stock/access", router);
}
