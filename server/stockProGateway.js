import { Router } from "express";
import { supportsStockProTest } from "../client/src/stockProAvailability.js";

// Only these new Stock Pro relations are reachable from the client.
const readableRelations = new Set([
  "companies", "company_members", "customers", "expenses", "inventory_count_items", "inventory_counts",
  "notifications", "org_departments", "org_equipment", "org_managements", "org_services", "org_sites", "org_units",
  "payment_transactions", "product_categories", "products", "project_activity", "project_change_requests",
  "project_documents", "project_issues", "project_meetings", "project_milestones", "project_raci", "project_risks",
  "project_task_assignees", "project_task_comments", "project_task_dependencies", "project_tasks", "project_team_members",
  "projects", "purchase_order_items", "purchase_orders", "sale_items", "sales", "spare_part_details",
  "spare_part_equipment_compatibility", "spare_part_repair_cycles", "spare_part_request_items", "spare_part_requests",
  "spare_part_reservations", "spare_part_supplier_quotes", "spare_part_unit_assignments", "stock_balances", "stock_lots",
  "stock_movements", "stock_return_items", "stock_returns", "stock_serial_numbers", "stock_transfer_items",
  "stock_transfers", "storage_locations", "suppliers", "user_module_permissions", "user_scope_assignments",
  "warehouse_service_assignments", "warehouse_unit_assignments", "warehouse_user_access", "warehouses"
]);

const readProcedures = new Set(["list_company_users_with_names", "list_spare_part_requesters"]);
const databaseOrigin = "https://ceetfduiikmnbahpmxbp.supabase.co";

export function createStockProGateway(requireAuth, requireStock, {
  supabaseUrl,
  token = process.env.STOCK_PRO_API_TOKEN,
  key = process.env.STOCK_PRO_PUBLISHABLE_KEY,
  request = fetch
}) {
  const router = Router();

  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!supportsStockProTest(req.hostname) || supabaseUrl !== databaseOrigin ||
      !/^[a-f\d]{64}$/.test(token || "") || !/^sb_publishable_[a-z\d_-]+$/i.test(key || "")) {
      return res.status(404).json({error: "Espace Stock Pro indisponible."});
    }
    next();
  }, requireAuth, requireStock, (req, res, next) => {
    const id = req.user.supabase_id;
    if (req.user.role !== "admin" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id || "")) {
      return res.status(403).json({error: "L’accès à la copie Stock Pro est réservé aux administrateurs Engineering."});
    }
    next();
  });

  async function upstream(req, path, options = {}) {
    const headers = {
      apikey: key,
      "Accept-Profile": "stock_pro",
      "Content-Profile": "stock_pro",
      "X-Engineering-Stock-Actor": req.user.supabase_id,
      "X-Engineering-Stock-Token": token,
      "Content-Type": "application/json"
    };
    if (req.get("accept") === "application/vnd.pgrst.object+json") headers.Accept = req.get("accept");
    if (req.get("prefer") === "count=exact") headers.Prefer = "count=exact";
    return request(databaseOrigin + "/rest/v1/" + path, {
      method: options.method ?? req.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "error",
      signal: AbortSignal.timeout(10000)
    });
  }

  async function forward(req, res, path, options) {
    try {
      const response = await upstream(req, path, options);
      for (const name of ["Content-Type", "Content-Range", "Range-Unit"]) {
        const header = response.headers.get(name);
        if (header) res.set(name, header);
      }
      if (!response.ok) return res.status(response.status).json({message: "Consultation Stock Pro indisponible pour cette requête."});
      return res.status(response.status).send(await response.text());
    } catch {
      return res.status(503).json({message: "La base Stock Pro est temporairement indisponible."});
    }
  }

  router.get("/session", async (req, res) => {
    try {
      const response = await upstream(req, "rpc/start_engineering_session", {method: "POST", body: {}});
      if (!response.ok) throw new Error("Stock Pro session unavailable");
      const user = req.user;
      return res.json({id: user.supabase_id, name: [user.prenom, user.nom].filter(Boolean).join(" ") || user.username || "Engineering"});
    } catch {
      return res.status(503).json({error: "La session Stock Pro ne peut pas être ouverte."});
    }
  });
  router.get("/data/:table", (req, res) => {
    const table = req.params.table;
    if (!readableRelations.has(table)) return res.status(404).json({message: "Ressource Stock Pro inconnue."});
    const search = new URL(req.originalUrl, databaseOrigin).search;
    return forward(req, res, table + search);
  });
  router.post("/data/rpc/:procedure", (req, res) => {
    const procedure = req.params.procedure;
    if (!readProcedures.has(procedure)) return res.status(405).json({message: "Cette action n’est pas disponible sur la copie TEST."});
    return forward(req, res, "rpc/" + procedure, {body: req.body});
  });
  router.use((_req, res) => res.status(405).json({message: "La copie Stock Pro est en lecture seule sur TEST."}));

  return router;
}
