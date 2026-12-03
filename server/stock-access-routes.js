import express from "express";
import crypto from "crypto";

export const SOPHAL_COMPANY_ID = "496c6d2b-df22-4859-af96-48196b0a39c3";
export const STOCK_MODULES = [
  "dashboard", "projects", "requests", "products", "categories", "stock", "warehouses",
  "suppliers", "customers", "purchases", "sales", "transfers", "inventory", "locations",
  "lots", "spareParts", "returns", "expenses", "payments", "reports", "users", "settings",
  "organization", "equipment", "warehouseMap", "mobileAssistant", "controlCenter", "ownerCenter"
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
  // The SSO route below reads its secret at request time; other admin routes
  // retain their server-only service credentials for their existing handlers.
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
        engineeringStore("effectif", {
          query: "?select=id,username,nom,prenom,email,fonction,actif&order=nom.asc,prenom.asc"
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
            stockAuthUserId: assignment.stock_auth_user_id || "",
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


  // Only expose existing, active SOPHAL members to Engineering administrators.
  // Auth metadata and service credentials remain server-side.
  router.get("/auth-users", ...requireAdmin, async (_req, res) => {
    try {
      if (!stockServiceKey) {
        return res.status(503).json({
          error: "La connexion sécurisée Stock Pro n'est pas configurée.",
          code: "STOCK_PRO_READ_KEY_NOT_CONFIGURED"
        });
      }
      const members = await adminRequest(STOCK_URL, stockServiceKey, "company_members", {
        query: "?select=user_id,role&company_id=eq." + SOPHAL_COMPANY_ID + "&is_active=eq.true"
      });
      const memberRoles = new Map((members || []).map(row => [String(row.user_id), row.role || "member"]));
      if (!memberRoles.size) return res.set("Cache-Control", "no-store").json([]);
      const authResponse = await fetch(STOCK_URL + "/auth/v1/admin/users?page=1&per_page=1000", {
        headers: { apikey: stockServiceKey, Authorization: "Bearer " + stockServiceKey }
      });
      const authPayload = await authResponse.json().catch(() => ({}));
      if (!authResponse.ok) throw new Error("Impossible de charger les comptes Auth Stock Pro.");
      const users = Array.isArray(authPayload.users) ? authPayload.users : [];
      const candidates = users
        .filter(user => memberRoles.has(String(user.id)) && user.email &&
          !user.deleted_at &&
          (!user.banned_until || new Date(user.banned_until).getTime() <= Date.now()))
        .map(user => ({
          id: String(user.id),
          email: String(user.email),
          displayName: String(user.user_metadata?.full_name || user.user_metadata?.name || user.email),
          role: memberRoles.get(String(user.id))
        }))
        .sort((a, b) => a.email.localeCompare(b.email));
      res.set("Cache-Control", "no-store").json(candidates);
    } catch (error) {
      res.status(503).json({ error: "Impossible de charger les comptes SOPHAL existants.", detail: error.message });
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
      const employees = await engineeringStore("effectif", {
        query: `?select=id,username,actif&id=eq.${encodeURIComponent(id)}&limit=1`
      });
      const employee = employees[0];
      if (!employee) return res.status(404).json({ error: "Utilisateur Engineering introuvable." });
      if (employee.actif !== true && Number(employee.actif) !== 1) {
        return res.status(403).json({ error: "Un utilisateur Engineering inactif ne peut pas recevoir un accès Stock Pro." });
      }
      const enabled = req.body?.enabled === true;
      const permissions = normalizePermissions(req.body?.permissions);
      const stockAuthUserId = String(req.body?.stockAuthUserId || "").trim();
      if (enabled && !UUID_RE.test(stockAuthUserId)) return res.status(400).json({ error: "Associez d'abord un UUID Auth existant de Gestion Stock Pro." });
      if (stockAuthUserId && !UUID_RE.test(stockAuthUserId)) return res.status(400).json({ error: "UUID du compte Gestion Stock Pro invalide." });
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
      if (!stockServiceKey) return res.status(503).json({ error: "La liaison sécurisée Stock Pro n'est pas configurée." });
      if (enabled) {
        const authResponse = await fetch(STOCK_URL + "/auth/v1/admin/users/" + encodeURIComponent(stockAuthUserId), {
          headers: { apikey: stockServiceKey, Authorization: "Bearer " + stockServiceKey }
        });
        if (!authResponse.ok) return res.status(400).json({ error: "Compte Auth Stock Pro introuvable. Aucun compte n'a été créé." });
        const authUser = await authResponse.json();
        if (!authUser?.id || authUser.id !== stockAuthUserId || !authUser.email ||
            authUser.deleted_at || (authUser.banned_until && new Date(authUser.banned_until).getTime() > Date.now())) {
          return res.status(400).json({ error: "Compte Auth Stock Pro existant invalide ou désactivé." });
        }
        const members = await adminRequest(STOCK_URL, stockServiceKey, "company_members", {
          query: "?select=user_id&company_id=eq." + SOPHAL_COMPANY_ID + "&user_id=eq." + stockAuthUserId + "&is_active=eq.true&limit=1"
        });
        if (!members.length) return res.status(403).json({ error: "Ce compte n'est pas membre actif de SOPHAL." });
        const duplicateLinks = await engineeringStore("engineering_stock_access", {
          query: "?select=engineering_user_id&stock_auth_user_id=eq." + encodeURIComponent(stockAuthUserId) +
            "&enabled=eq.true&engineering_user_id=neq." + encodeURIComponent(String(employee.id)) + "&limit=1"
        });
        if (duplicateLinks.length) {
          return res.status(409).json({ error: "Ce compte Stock Pro est déjà associé à un autre utilisateur Engineering." });
        }
      }
      await adminRequest(STOCK_URL, stockServiceKey, "rpc/admin_set_engineering_sso_identity", {
        method: "POST",
        body: {
          p_engineering_user_id: String(employee.id),
          p_engineering_username: String(employee.username || ""),
          p_stock_auth_user_id: stockAuthUserId || null,
          p_is_active: enabled
        }
      });
      const payload = {
        engineering_user_id: String(employee.id),
        engineering_username: String(employee.username || ""),
        company_id: SOPHAL_COMPANY_ID,
        enabled,
        stock_auth_user_id: stockAuthUserId || null,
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
        identityLinked: Boolean(stockAuthUserId),
        effective: false,
        status: enabled ? "sso_exchange_ready_pending_secret_configuration" : "disabled",
        assignment: saved?.[0] || payload
      });
    } catch (error) {
      res.status(503).json({ error: "Enregistrement des affectations impossible.", detail: error.message });
    }
  });


  router.post("/sso-ticket", requireAuth, async (req, res) => {
    try {
      const ssoSharedSecret = String(process.env.ENGINEERING_SSO_SHARED_SECRET || "").trim();
      const stockServiceKey = String(process.env.STOCK_PRO_SERVICE_ROLE_KEY || "").trim();
      const engineeringServiceKey = String(process.env.ENGINEERING_DB_SERVICE_ROLE_KEY || "").trim();
      if (ssoSharedSecret.length < 32) {
        return res.status(503).json({
          error: "Le secret SSO est absent ou trop court dans l'environnement de cette Preview Vercel.",
          code: "SSO_SECRET_NOT_CONFIGURED",
          diagnostics: { secretPresent: ssoSharedSecret.length > 0, secretLengthValid: ssoSharedSecret.length >= 32, environment: process.env.VERCEL_ENV || "unknown", branch: process.env.VERCEL_GIT_COMMIT_REF || "unknown" }
        });
      }
      if (!engineeringServiceKey || !stockServiceKey) return res.status(503).json({
        error: "Les connexions serveur Engineering / Stock Pro sont incomplètes.",
        code: "STOCK_SERVER_KEYS_NOT_CONFIGURED",
        diagnostics: { engineeringKeyPresent: Boolean(engineeringServiceKey), stockKeyPresent: Boolean(stockServiceKey), environment: process.env.VERCEL_ENV || "unknown", branch: process.env.VERCEL_GIT_COMMIT_REF || "unknown" }
      });
      const username = String(req.user.username || "").trim();
      if (!username) return res.status(403).json({ error: "Identité Engineering non vérifiable." });
      const allowedStockPages = new Set([
        "dashboard", "projects", "requests", "products", "categories", "stock",
        "warehouses", "suppliers", "customers", "purchases", "sales", "transfers",
        "inventory", "locations", "lots", "spareParts", "returns", "expenses",
        "payments", "reports", "users", "settings", "organization", "equipment",
        "warehouseMap", "mobileAssistant", "controlCenter", "ownerCenter"
      ]);
      const requestedPage = String(req.body?.page || "dashboard").trim();
      if (!allowedStockPages.has(requestedPage)) {
        return res.status(400).json({ error: "Module Gestion Stock Pro invalide." });
      }
      const equipmentTag = String(req.body?.equipmentTag || "").trim().slice(0, 100);
      const workOrderReference = String(req.body?.workOrderReference || "").trim().slice(0, 100);
      if (req.body?.equipmentTag && equipmentTag !== String(req.body.equipmentTag).trim()) return res.status(400).json({ error: "Tag équipement trop long." });
      if (req.body?.workOrderReference && workOrderReference !== String(req.body.workOrderReference).trim()) return res.status(400).json({ error: "Référence WO trop longue." });
      const employees = await engineeringStore("effectif", {
        query: "?select=id,username,actif&username=eq." + encodeURIComponent(username) + "&actif=eq.true&limit=2"
      });
      // Never choose an arbitrary identity if legacy data contains duplicate usernames.
      if (!Array.isArray(employees) || employees.length !== 1 || !employees[0]?.id ||
          (employees[0].actif !== true && Number(employees[0].actif) !== 1)) {
        return res.status(403).json({ error: "Identité Engineering absente ou ambiguë. Vérifiez l'unicité du nom utilisateur." });
      }
      const employee = employees[0];
      const rows = await engineeringStore("engineering_stock_access", {
        query: "?select=enabled,stock_auth_user_id,permissions,warehouse_ids,company_id&engineering_user_id=eq." + encodeURIComponent(String(employee.id)) + "&limit=1"
      });
      const assignment = rows[0];
      const permissions = normalizePermissions(assignment?.permissions);
      const warehouseIds = Array.isArray(assignment?.warehouse_ids) ? assignment.warehouse_ids : [];
      if (!assignment || assignment.enabled !== true || !assignment.stock_auth_user_id ||
          assignment.company_id !== SOPHAL_COMPANY_ID || !Object.values(permissions).some(p => p.can_view) || !warehouseIds.length) {
        return res.status(403).json({ error: "Accès Stock Pro non activé ou affectation incomplète." });
      }
      const permissionModuleByPage = {
        dashboard: "dashboard", projects: "projects", requests: "requests",
        products: "products", categories: "categories", stock: "stock",
        warehouses: "warehouses", suppliers: "suppliers", customers: "reports",
        purchases: "stock", sales: "reports", transfers: "transfers",
        inventory: "inventory", locations: "locations", lots: "lots",
        spareParts: "spareParts", returns: "inventory", expenses: "reports",
        payments: "reports", reports: "reports", users: "users",
        settings: "settings", organization: "organization", equipment: "equipment",
        warehouseMap: "locations", mobileAssistant: "spareParts",
        controlCenter: "dashboard", ownerCenter: "users"
      };
      const requiredModule = permissionModuleByPage[requestedPage];
      if (!requiredModule || permissions[requiredModule]?.can_view !== true) {
        return res.status(403).json({ error: "Accès refusé pour ce module Gestion Stock Pro." });
      }
      // Keep the signed ticket compact: Supabase's request gateway rejects oversized bodies.
      // Only explicitly granted actions need to be carried; omitted actions remain denied.
      const ticketPermissions = Object.fromEntries(
        Object.entries(permissions)
          .map(([moduleKey, actions]) => [moduleKey, Object.fromEntries(
            Object.entries(actions).filter(([, allowed]) => allowed === true)
          )])
          .filter(([, actions]) => Object.keys(actions).length > 0)
      );
      const now = Math.floor(Date.now() / 1000);
      const b64 = value => Buffer.from(value).toString("base64url");
      const header = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
      const payload = b64(JSON.stringify({
        iss: "engineering",
        aud: "gestion-stock-pro-sophal-sso",
        sub: String(employee.id),
        company_id: SOPHAL_COMPANY_ID,
        stock_auth_user_id: assignment.stock_auth_user_id,
        permissions: ticketPermissions,
        warehouse_ids: warehouseIds,
        iat: now,
        exp: now + 60,
        nonce: crypto.randomBytes(32).toString("base64url")
      }));
      const signature = crypto.createHmac("sha256", ssoSharedSecret).update(header + "." + payload).digest("base64url");
      const ticket = header + "." + payload + "." + signature;
      // Keep the bearer ticket server-to-server; never return it to the browser.
      const exchangeResponse = await fetch(STOCK_URL + "/functions/v1/engineering-sso-exchange", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: stockServiceKey }, body: JSON.stringify({ ticket })
      });
      const exchange = await exchangeResponse.json().catch(() => ({}));
      if (!exchangeResponse.ok || !exchange.token_hash) return res.status(exchangeResponse.status || 502).json(exchange);
      const callback = process.env.STOCK_PRO_SSO_CALLBACK_URL || "";
      let target;
      try { target = new URL(callback); } catch { return res.status(503).json({ error: "URL de retour SSO Stock Pro non configurée." }); }
      const allowedCallbackHosts = new Set(["gestion-stock-pro.aminegounani9.workers.dev"]);
      const isVercelPreview = target.hostname.endsWith(".vercel.app");
      if (target.protocol !== "https:" || (!isVercelPreview && !allowedCallbackHosts.has(target.hostname))) return res.status(503).json({ error: "URL de retour SSO Stock Pro invalide." });
      target.searchParams.set("page", requestedPage);
      target.hash = new URLSearchParams({ sso_token_hash: exchange.token_hash, sso_company_id: SOPHAL_COMPANY_ID }).toString();
      // Equipment context is a prefill hint only; Stock Pro resolves an exact active SOPHAL tag after SSO.
      if (equipmentTag) target.searchParams.set("engineering_equipment_tag", equipmentTag);
      if (workOrderReference) target.searchParams.set("engineering_work_order", workOrderReference);
      res.set("Cache-Control", "no-store").json({ ok: true, redirect_url: target.toString(), expires_in: 60 });
    } catch (error) {
      res.status(503).json({ error: "Impossible de créer le ticket SSO.", detail: error.message });
    }
  });


  // Admin-triggered, signed full equipment synchronization from Engineering to SOPHAL Stock Pro.
  router.post("/equipment/sync", ...requireAdmin, async (_req, res) => {
    try {
      const secret = String(process.env.ENGINEERING_SSO_SHARED_SECRET || "").trim();
      if (secret.length < 32 || !engineeringServiceKey || !stockServiceKey) {
        return res.status(503).json({ error: "La synchronisation Engineering / Stock Pro n'est pas configurée." });
      }
      const machines = await engineeringStore("machines", {
        query: "?select=uuid,tag,designation,unite,groupe,zone,marque,modele,numero_serie,date_mise_service,actif,commentaire,date_modification&order=tag.asc"
      });
      if (!Array.isArray(machines) || machines.length > 1000) {
        return res.status(502).json({ error: "Référentiel Engineering invalide ou trop volumineux." });
      }
      const payload = JSON.stringify({ company_id: SOPHAL_COMPANY_ID, source: "engineering", machines });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomBytes(24).toString("base64url");
      const signature = crypto.createHmac("sha256", secret)
        .update(timestamp + "." + nonce + "." + payload)
        .digest("base64url");
      const response = await fetch(STOCK_URL + "/functions/v1/engineering-equipment-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: stockServiceKey,
          "x-engineering-timestamp": timestamp,
          "x-engineering-nonce": nonce,
          "x-engineering-signature": signature
        },
        body: payload
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 207) {
        return res.status(response.status || 502).json({
          error: "La synchronisation des équipements Stock Pro a échoué.",
          detail: result.error || "Erreur du service Stock Pro."
        });
      }
      return res.status(response.status === 207 ? 207 : 200).json(result);
    } catch (error) {
      return res.status(502).json({ error: "Synchronisation des équipements impossible.", detail: error.message });
    }
  });

  app.use("/api/stock/access", router);
}
