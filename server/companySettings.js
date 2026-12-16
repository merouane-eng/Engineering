/* Informations de la société (en-tête et logo des documents imprimés) et données
   complémentaires pour l'impression des work orders et des PM.
   Table additive public.app_societe (une seule ligne, id = 1). */

export const COMPANY_TABLE = "app_societe";
export const COMPANY_FIELDS = ["nom","activite","adresse","ville","pays","telephone","email","site_web",
  "registre_commerce","nif","nis","article_imposition","pied_de_page","couleur"];
const MAX_TEXT = 400, MAX_FOOTER = 600, MAX_LOGO = 700_000;
const LOGO_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export function cleanCompany(body = {}) {
  const out = {};
  for (const key of COMPANY_FIELDS) {
    const value = String(body[key] ?? "").replace(/\s+$/g, "").trim();
    out[key] = value.slice(0, key === "pied_de_page" ? MAX_FOOTER : MAX_TEXT) || null;
  }
  if (out.couleur && !/^#[0-9a-fA-F]{6}$/.test(out.couleur)) out.couleur = null;
  if (body.logo === null || body.logo === "") out.logo = null;
  else if (body.logo !== undefined) {
    const logo = String(body.logo);
    if (logo.length > MAX_LOGO) throw Object.assign(new Error("Logo trop volumineux (500 Ko maximum)."), { status: 400 });
    if (!LOGO_RE.test(logo)) throw Object.assign(new Error("Format de logo non pris en charge (PNG, JPG, WEBP ou SVG)."), { status: 400 });
    out.logo = logo;
  }
  return out;
}

const ids = list => [...new Set((Array.isArray(list) ? list : []).map(Number).filter(n => Number.isSafeInteger(n) && n > 0))].slice(0, 500);
const inList = list => "in.(" + list.join(",") + ")";
const inText = list => "in.(" + list.map(v => '"' + String(v).replace(/"/g, "") + '"').join(",") + ")";

export function registerCompanyRoutes(app, { requireAuth, requireModule, supabaseRequest, remoteModuleRows, userName }) {
  const read = async () => (await supabaseRequest(COMPANY_TABLE, { query: "?select=*&id=eq.1&limit=1" }).catch(() => []))[0] || {};

  // Lecture : tout utilisateur connecté (nécessaire pour imprimer).
  app.get("/api/societe", requireAuth, async (_req, res) => {
    try {
      const row = await read();
      res.set("Cache-Control", "no-store");
      res.json({ ...Object.fromEntries(COMPANY_FIELDS.map(k => [k, row[k] ?? ""])), logo: row.logo || "", modifie_le: row.modifie_le || null, modifie_par: row.modifie_par || "" });
    } catch (error) { res.status(502).json({ error: "Informations société indisponibles : " + error.message }); }
  });

  // Modification : administrateurs uniquement (même contrôle que Paramètres).
  app.put("/api/societe", requireAuth, requireModule("parametres"), async (req, res) => {
    try {
      const data = cleanCompany(req.body || {});
      const row = { id: 1, ...data, modifie_par: userName(req.user), modifie_le: new Date().toISOString() };
      const saved = await supabaseRequest(COMPANY_TABLE, { method: "POST", query: "?on_conflict=id&select=*", prefer: "resolution=merge-duplicates,return=representation", body: [row] });
      res.json(saved?.[0] || row);
    } catch (error) { res.status(error.status || 502).json({ error: error.status ? error.message : "Enregistrement impossible : " + error.message }); }
  });

  // Détails pour l'impression : pièces utilisées et désignation des machines.
  // Seuls les WO / PM visibles par l'utilisateur (mêmes règles que les listes) sont renvoyés.
  app.post("/api/impression/details", requireAuth, async (req, res) => {
    const type = req.body?.type === "pm" ? "pm" : "wo";
    const module = type === "pm" ? "pm" : "liste";
    requireModule(module)(req, res, async () => {
      try {
        const asked = ids(req.body?.ids);
        if (!asked.length) return res.json({ pieces: {}, machines: {} });
        const visible = new Set((await remoteModuleRows(module, req.user)).map(r => Number(r.id)));
        const allowed = asked.filter(id => visible.has(id));
        if (!allowed.length) return res.json({ pieces: {}, machines: {} });
        const pieces = {};
        const push = (key, row) => { (pieces[key] ||= []).push({ reference: row.reference || "", nom: row.nom || "", quantite: row.quantite ?? "", source: row.source || "", date: String(row.date_utilisation || "").slice(0, 10) }); };
        let tags = [];
        if (type === "wo") {
          const [pannes, pp, hist] = await Promise.all([
            supabaseRequest("pannes", { query: "?select=id,machine&id=" + inList(allowed) }),
            supabaseRequest("panne_pieces", { query: "?select=id,panne_id,reference,nom,quantite,date_utilisation&panne_id=" + inList(allowed) + "&order=id.asc" }).catch(() => []),
            supabaseRequest("pieces_historique", { query: "?select=id,panne_id,panne_piece_id,reference,nom,quantite,date_utilisation,source&panne_id=" + inList(allowed) + "&order=id.asc" }).catch(() => [])
          ]);
          tags = pannes.map(p => p.machine);
          for (const row of pp) push(row.panne_id, { ...row, source: "Hors stock" });
          for (const row of hist) if (!row.panne_piece_id) push(row.panne_id, { ...row, source: "Stock" });
        } else {
          const [pms, hist] = await Promise.all([
            supabaseRequest("pm_programmees", { query: "?select=id,machine_tag&id=" + inList(allowed) }),
            supabaseRequest("pieces_historique", { query: "?select=id,pm_programmee_id,reference,nom,quantite,date_utilisation,source&pm_programmee_id=" + inList(allowed) + "&order=id.asc" }).catch(() => [])
          ]);
          tags = pms.map(p => p.machine_tag);
          for (const row of hist) push(row.pm_programmee_id, row);
        }
        tags = [...new Set(tags.filter(Boolean))].slice(0, 500);
        const machines = {};
        if (tags.length) {
          const rows = await supabaseRequest("machines", { query: "?select=tag,designation,marque,modele,zone&tag=" + inText(tags) }).catch(() => []);
          for (const m of rows) machines[m.tag] = { designation: m.designation || "", marque: m.marque || "", modele: m.modele || "", zone: m.zone || "" };
        }
        res.json({ pieces, machines });
      } catch (error) { res.status(502).json({ error: "Préparation de l'impression impossible : " + error.message }); }
    });
  });
}
