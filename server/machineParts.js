/* Pièces de rechange par machine : référentiel (machine_pieces) et historique
   (panne_pieces + pieces_historique). Import / export Excel.
   Provisoire en attendant le module Gestion de stock : les pièces restent
   identifiées par (référence, nom) et pourront être rattachées plus tard à un
   article de stock. Aucune donnée existante n'est modifiée ou supprimée, sauf le
   retrait explicite d'un lien du référentiel par un utilisateur autorisé. */
import { readXlsx, makeXlsx } from "./excel.js";

export const HISTORY_TABLE = "pieces_historique";

export const partKey = (reference, nom) => {
  const norm = value => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .trim().replace(/\s+/g, " ").toLowerCase();
  return norm(reference) && !["na", "n/a", "-", "—"].includes(norm(reference))
    ? "ref:" + norm(reference) : "nom:" + norm(nom);
};

const text = (value, max = 300) => String(value ?? "").trim().slice(0, max);
const quantity = value => Math.max(1, Math.min(100000, Math.round(Number(value) || 1)));

/* Normalise une date Excel (nombre de série) ou texte en AAAA-MM-JJ. */
export function excelDate(value) {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Math.round((value - 25569) * 86400000));
    return date.toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  let m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

/* Regroupe l'historique par pièce : nombre d'utilisations, quantité, dernière date. */
export function summarizeHistory(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!text(row.nom)) continue;
    const key = row.machine + "|" + partKey(row.reference, row.nom);
    const current = map.get(key) || { machine: row.machine, piece_id: row.piece_id || null, nom: row.nom,
      reference: row.reference || "", utilisations: 0, quantite: 0, derniere_utilisation: "" };
    current.utilisations += 1;
    current.quantite += Number(row.quantite || 1);
    if (String(row.date_utilisation || "") > current.derniere_utilisation) {
      current.derniere_utilisation = String(row.date_utilisation || "");
      current.nom = row.nom; current.reference = row.reference || current.reference;
      current.piece_id = row.piece_id || current.piece_id;
    }
    map.set(key, current);
  }
  return [...map.values()].sort((a, b) => b.derniere_utilisation.localeCompare(a.derniere_utilisation) || a.nom.localeCompare(b.nom, "fr"));
}

/* Prépare l'ajout en lot de pièces au catalogue et au référentiel des machines,
   sans doublon. Retourne les lignes à créer ; pure (testable). */
export function planReferentiel(items, catalog, links) {
  const catalogByKey = new Map();
  for (const piece of catalog) if (piece.actif !== false) {
    const key = partKey(piece.reference, piece.nom);
    if (!catalogByKey.has(key)) catalogByKey.set(key, piece);
  }
  const linked = new Set(links.map(link => link.machine + "|" + partKey(link.reference, link.nom)));
  const newPieces = new Map(), newLinks = [], skipped = [];
  for (const item of items) {
    const key = partKey(item.reference, item.nom);
    const linkKey = item.machine + "|" + key;
    if (linked.has(linkKey)) { skipped.push(item); continue; }
    linked.add(linkKey);
    const existing = catalogByKey.get(key);
    if (!existing && !newPieces.has(key)) newPieces.set(key, { nom: item.nom, reference: item.reference || null, description: item.description || null, actif: true });
    newLinks.push({ machine: item.machine, key, nom: item.nom, reference: item.reference || null, piece_id: existing?.id || null });
  }
  return { newPieces: [...newPieces.values()], newLinks, skipped, catalogByKey };
}

export function registerMachinePartsRoutes(app, deps) {
  const { requireAuth, supabaseRequest, supabaseReadAll, visibleMachineRows, remoteModuleRows,
    isAdmin, isLead, permittedModule, permissionAllowed, localTimestamp } = deps;

  const canRead = user => ["machines", "saisie", "pm", "liste"].some(module => permittedModule(user, module));
  const canEdit = user => permissionAllowed(user, "machines", "edit");
  const readAccess = (req, res, next) => canRead(req.user) ? next() : res.status(403).json({ error: "Accès refusé" });
  const editAccess = (req, res, next) => canEdit(req.user) ? next() : res.status(403).json({ error: "Action non autorisée pour ce module." });
  const adminOnly = (req, res, next) => isAdmin(req.user) ? next() : res.status(403).json({ error: "Suppression réservée aux administrateurs." });

  const optionalHistory = query => supabaseReadAll(HISTORY_TABLE, query).catch(() => []);

  async function scope(user, machine) {
    const machines = await visibleMachineRows(user);
    const byTag = new Map(machines.map(row => [row.tag, row]));
    if (machine && !byTag.has(machine)) { const err = new Error("Machine hors de votre périmètre."); err.status = 403; throw err; }
    return { byTag, tags: machine ? [machine] : [...byTag.keys()] };
  }
  const inFilter = tags => "in.(" + tags.map(tag => '"' + String(tag).replace(/"/g, "") + '"').join(",") + ")";

  async function referentiel(user, machine) {
    const { byTag, tags } = await scope(user, machine);
    if (!tags.length) return [];
    const [links, catalog, history] = await Promise.all([
      machine ? supabaseRequest("machine_pieces", { query: "?select=id,machine,piece_id,reference,nom,created_at&machine=eq." + encodeURIComponent(machine) + "&order=nom.asc" })
        : supabaseReadAll("machine_pieces", "?select=id,machine,piece_id,reference,nom,created_at&order=id.asc"),
      supabaseReadAll("pieces", "?select=id,reference,nom,description,actif&order=id.asc"),
      historique(user, machine, { byTag, tags })
    ]);
    const pieceById = new Map(catalog.map(piece => [String(piece.id), piece]));
    const usage = new Map(summarizeHistory(history).map(row => [row.machine + "|" + partKey(row.reference, row.nom), row]));
    return links.filter(link => byTag.has(link.machine)).map(link => {
      const piece = pieceById.get(String(link.piece_id)) || {};
      const nom = link.nom || piece.nom || "", reference = link.reference || piece.reference || "";
      const used = usage.get(link.machine + "|" + partKey(reference, nom));
      return { id: link.id, machine: link.machine, designation: byTag.get(link.machine)?.designation || "",
        unite: byTag.get(link.machine)?.unite || "", piece_id: link.piece_id, nom, reference,
        description: piece.description || "", ajoute_le: String(link.created_at || "").slice(0, 10),
        utilisations: used?.utilisations || 0, derniere_utilisation: used?.derniere_utilisation || "" };
    }).filter(row => row.nom).sort((a, b) => a.machine.localeCompare(b.machine) || a.nom.localeCompare(b.nom, "fr"));
  }

  async function historique(user, machine, known = null) {
    const { byTag, tags } = known || await scope(user, machine);
    if (!tags.length) return [];
    const machineQuery = machine ? "&machine=eq." + encodeURIComponent(machine) : "";
    const [pannes, others] = await Promise.all([
      supabaseReadAll("panne_pieces", "?select=id,panne_id,piece_id,machine,wo,reference,nom,quantite,date_utilisation,technicien" + machineQuery + "&order=id.asc"),
      optionalHistory("?select=*" + machineQuery + "&order=id.asc")
    ]);
    let visiblePannes = null;
    if (!isAdmin(user) && !isLead(user)) {
      const rows = await remoteModuleRows("liste", user);
      visiblePannes = new Set(rows.map(row => String(row.id)));
    }
    // Table unique pieces_historique (Panne / PM / Import). Les lignes de panne_pieces
    // pas encore recopiées (créées par la production) sont ajoutées pour ne rien perdre.
    const linked = new Set(others.map(row => String(row.panne_piece_id || "")).filter(Boolean));
    const panneVisible = row => !visiblePannes || visiblePannes.has(String(row.panne_id));
    return [
      ...others.filter(row => byTag.has(row.machine) && (row.source !== "Panne" || panneVisible(row)))
        .map(row => ({ ...row, uid: "hist-" + row.id, source: row.source || "PM" })),
      ...pannes.filter(row => !linked.has(String(row.id)) && byTag.has(row.machine) && panneVisible(row))
        .map(row => ({ ...row, uid: "panne-" + row.id, source: "Panne" }))
    ].map(row => ({ ...row, designation: byTag.get(row.machine)?.designation || "", date_utilisation: String(row.date_utilisation || "").slice(0, 10) }))
      .sort((a, b) => b.date_utilisation.localeCompare(a.date_utilisation) || String(b.uid).localeCompare(String(a.uid)));
  }

  /* Ajoute en lot au catalogue et au référentiel (sans doublon). */
  async function addToReferentiel(items) {
    if (!items.length) return { added: 0, skipped: 0, pieces: [] };
    const machines = [...new Set(items.map(item => item.machine))];
    const [catalog, links] = await Promise.all([
      supabaseReadAll("pieces", "?select=id,reference,nom,actif&order=id.asc"),
      supabaseReadAll("machine_pieces", "?select=id,machine,piece_id,reference,nom&machine=" + inFilter(machines) + "&order=id.asc")
    ]);
    const plan = planReferentiel(items, catalog, links);
    if (plan.newPieces.length) {
      const created = await supabaseRequest("pieces", { method: "POST", query: "?select=id,reference,nom,actif", prefer: "return=representation", body: plan.newPieces });
      for (const piece of created || []) plan.catalogByKey.set(partKey(piece.reference, piece.nom), piece);
    }
    const now = new Date().toISOString();
    const rows = plan.newLinks.map(link => {
      const piece = plan.catalogByKey.get(link.key);
      return { machine: link.machine, piece_id: piece?.id || link.piece_id || null, reference: link.reference, nom: link.nom, created_at: now };
    }).filter(row => row.piece_id);
    if (rows.length) await supabaseRequest("machine_pieces", { method: "POST", query: "?select=id", prefer: "return=representation", body: rows });
    return { added: rows.length, skipped: plan.skipped.length, catalogByKey: plan.catalogByKey };
  }

  /* Enregistre des pièces consommées hors panne (PM, import) dans l'historique,
     puis les ajoute au référentiel si absentes. */
  async function recordHistory(rows) {
    if (!rows.length) return { added: 0, referentiel: 0 };
    const ref = await addToReferentiel(rows.map(row => ({ machine: row.machine, nom: row.nom, reference: row.reference })));
    const body = rows.map(row => ({ ...row, piece_id: row.piece_id || ref.catalogByKey?.get(partKey(row.reference, row.nom))?.id || null }));
    await supabaseRequest(HISTORY_TABLE, { method: "POST", query: "?select=id", prefer: "return=representation", body });
    return { added: body.length, referentiel: ref.added };
  }

  const fail = (res, error, label) => res.status(error.status || 502).json({ error: error.status ? error.message : `${label} : ${error.message}` });

  app.get("/api/machine-pieces/referentiel", requireAuth, readAccess, async (req, res) => {
    try { res.json(await referentiel(req.user, text(req.query.machine, 80))); }
    catch (error) { fail(res, error, "Chargement du référentiel impossible"); }
  });
  app.get("/api/machine-pieces/historique", requireAuth, readAccess, async (req, res) => {
    try { res.json(await historique(req.user, text(req.query.machine, 80))); }
    catch (error) { fail(res, error, "Chargement de l'historique impossible"); }
  });

  /* Liste de choix pour la saisie de panne et la PM : historique et référentiel. */
  app.get("/api/machine-pieces/choix", requireAuth, readAccess, async (req, res) => {
    try {
      const machine = text(req.query.machine, 80);
      if (!machine) return res.json({ historique: [], referentiel: [], lignes: [] });
      const { byTag, tags } = await scope(req.user, machine);
      const [lignes, refRows] = await Promise.all([historique(req.user, machine, { byTag, tags }), referentiel(req.user, machine)]);
      const fromHistory = summarizeHistory(lignes);
      const historyKeys = new Set(fromHistory.map(row => partKey(row.reference, row.nom)));
      res.json({ historique: fromHistory, referentiel: refRows.map(row => ({ ...row, dans_historique: historyKeys.has(partKey(row.reference, row.nom)) })), lignes: lignes.slice(0, 100) });
    } catch (error) { fail(res, error, "Chargement des pièces impossible"); }
  });

  app.post("/api/machine-pieces/referentiel", requireAuth, editAccess, async (req, res) => {
    try {
      const machine = text(req.body.machine, 80), nom = text(req.body.nom), reference = text(req.body.reference, 120), description = text(req.body.description, 500);
      if (!machine || !nom) return res.status(400).json({ error: "Machine et nom de pièce obligatoires." });
      await scope(req.user, machine);
      const result = await addToReferentiel([{ machine, nom, reference, description }]);
      if (!result.added) return res.status(409).json({ error: "Cette pièce est déjà dans le référentiel de la machine." });
      res.status(201).json({ ok: true });
    } catch (error) { fail(res, error, "Ajout au référentiel impossible"); }
  });

  /* Supprime des lignes d'historique là où elles ont été saisies (panne ou PM),
     et met à jour le texte « pièces consommées » des pannes concernées. */
  async function deleteHistoryRows(rows) {
    if (!rows.length) return 0;
    const historyIds = rows.filter(row => String(row.uid).startsWith("hist-")).map(row => row.id);
    const panneRowIds = [...new Set(rows.map(row => row.uid.startsWith("panne-") ? row.id : row.panne_piece_id).filter(Boolean))];
    const panneIds = [...new Set(rows.map(row => row.panne_id).filter(Boolean))];
    if (historyIds.length) await supabaseRequest(HISTORY_TABLE, { method: "DELETE", query: "?id=in.(" + historyIds.map(Number).join(",") + ")", prefer: "return=minimal" });
    if (panneRowIds.length) await supabaseRequest("panne_pieces", { method: "DELETE", query: "?id=in.(" + panneRowIds.map(Number).join(",") + ")", prefer: "return=minimal" });
    for (const panneId of panneIds) {
      const remaining = await supabaseRequest("panne_pieces", { query: "?select=reference,nom,quantite&panne_id=eq." + Number(panneId) + "&order=id.asc" });
      const textValue = remaining.map(p => `${p.reference ? p.reference + " — " : ""}${p.nom} (x${Math.max(1, Number(p.quantite || 1))})`).join("; ") || null;
      await supabaseRequest("pannes", { method: "PATCH", query: "?id=eq." + Number(panneId), prefer: "return=minimal", body: { pieces_consommees: textValue } });
    }
    return rows.length;
  }

  app.delete("/api/machine-pieces/historique/:uid", requireAuth, adminOnly, async (req, res) => {
    try {
      const all = await historique(req.user, "");
      const row = all.find(item => item.uid === String(req.params.uid));
      if (!row) return res.status(404).json({ error: "Ligne d'historique introuvable." });
      await deleteHistoryRows([row]);
      res.json({ ok: true, message: `« ${row.nom} » retirée de l'historique${row.source === "Panne" ? " et de la panne " + (row.wo || "") : row.source === "PM" ? " et de la PM" : ""}.` });
    } catch (error) { fail(res, error, "Suppression de l'historique impossible"); }
  });

  app.delete("/api/machine-pieces/referentiel/:id", requireAuth, adminOnly, async (req, res) => {
    try {
      const found = await supabaseRequest("machine_pieces", { query: "?select=id,machine,piece_id,reference,nom&id=eq." + encodeURIComponent(req.params.id) + "&limit=1" });
      const link = found[0];
      if (!link) return res.status(404).json({ error: "Lien introuvable." });
      const key = partKey(link.reference, link.nom);
      const used = (await historique(req.user, link.machine)).filter(row =>
        (link.piece_id && String(row.piece_id) === String(link.piece_id)) || partKey(row.reference, row.nom) === key);
      const removed = await deleteHistoryRows(used);
      await supabaseRequest("machine_pieces", { method: "DELETE", query: "?id=eq." + encodeURIComponent(link.id), prefer: "return=minimal" });
      res.json({ ok: true, message: `« ${link.nom} » retirée du référentiel de ${link.machine}` + (removed ? ` et de ${removed} ligne(s) d'historique (pannes / PM).` : ".") });
    } catch (error) { fail(res, error, "Retrait du référentiel impossible"); }
  });

  const SHEETS = {
    referentiel: { name: "Référentiel pièces", columns: ["machine", "designation_machine", "nom_piece", "reference", "description", "utilisations", "derniere_utilisation"],
      required: ["machine", "nom_piece"],
      help: ["Une ligne = une pièce du référentiel d'une machine (TAG machine).", "Les pièces déjà présentes pour la machine sont ignorées.", "Les colonnes utilisations et derniere_utilisation sont ignorées à l'import."] },
    historique: { name: "Historique pièces", columns: ["date", "machine", "designation_machine", "origine", "wo", "nom_piece", "reference", "quantite", "technicien", "commentaire"],
      required: ["date", "machine", "nom_piece"],
      help: ["Une ligne = une consommation de pièce (date AAAA-MM-JJ ou JJ/MM/AAAA).", "À l'import, chaque pièce est aussi ajoutée au référentiel de la machine si elle n'y est pas.", "Les lignes exportées depuis des pannes (origine Panne) restent liées à leur panne ; réimportées, elles sont ignorées."] }
  };

  app.get("/api/machine-pieces/:kind/excel", requireAuth, readAccess, async (req, res) => {
    try {
      const kind = req.params.kind, sheet = SHEETS[kind];
      if (!sheet) return res.status(404).json({ error: "Export inconnu." });
      const machine = text(req.query.machine, 80), template = req.query.template === "1";
      let rows = [];
      if (!template && kind === "referentiel") rows = (await referentiel(req.user, machine)).map(r => [r.machine, r.designation, r.nom, r.reference, r.description, r.utilisations, r.derniere_utilisation]);
      if (!template && kind === "historique") rows = (await historique(req.user, machine)).map(r => [r.date_utilisation, r.machine, r.designation, r.source, r.wo || "", r.nom, r.reference || "", r.quantite, r.technicien || "", r.commentaire || ""]);
      const bytes = makeXlsx(sheet.columns, rows, { name: sheet.name, instructions: sheet.help });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="pieces_${kind}.xlsx"`);
      res.send(Buffer.from(bytes));
    } catch (error) { fail(res, error, "Export impossible"); }
  });

  app.post("/api/machine-pieces/:kind/import", requireAuth, editAccess, async (req, res) => {
    try {
      const kind = req.params.kind, sheet = SHEETS[kind];
      if (!sheet) return res.status(404).json({ error: "Import inconnu." });
      const buffer = Buffer.from(String(req.body.file || ""), "base64");
      if (!buffer.length || buffer.length > 3 * 1024 * 1024) return res.status(400).json({ error: "Fichier Excel manquant ou supérieur à 3 Mo." });
      const matrix = readXlsx(buffer);
      const header = (matrix[0] || []).map(cell => text(cell).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "_"));
      const col = name => header.indexOf(name);
      const missing = sheet.required.filter(name => col(name) < 0);
      if (missing.length) return res.status(400).json({ error: "Colonnes manquantes : " + missing.join(", ") + ". Télécharger le modèle." });
      const { byTag } = await scope(req.user, "");
      const errors = [], items = [];
      matrix.slice(1).forEach((cells, index) => {
        const get = name => col(name) >= 0 ? cells[col(name)] : "";
        if (cells.every(cell => text(cell) === "")) return;
        const line = index + 2, machine = text(get("machine"), 80), nom = text(get("nom_piece"));
        if (!machine || !nom) return errors.push({ line, message: "Machine et nom de pièce obligatoires." });
        if (!byTag.has(machine)) return errors.push({ line, message: `Machine ${machine} inconnue ou hors de votre périmètre.` });
        if (kind === "referentiel") return items.push({ machine, nom, reference: text(get("reference"), 120), description: text(get("description"), 500) });
        if (/^panne$/i.test(text(get("origine")))) return errors.push({ line, message: "Ligne issue d'une panne : déjà dans l'historique, ignorée." });
        const date = excelDate(get("date"));
        if (!date) return errors.push({ line, message: "Date invalide." });
        items.push({ source: "Import", machine, nom, reference: text(get("reference"), 120) || null, quantite: quantity(get("quantite")),
          date_utilisation: date, wo: text(get("wo"), 80) || null, technicien: text(get("technicien"), 120) || null,
          commentaire: text(get("commentaire"), 500) || null, cree_par: [req.user.nom, req.user.prenom].filter(Boolean).join(" ") || null });
      });
      if (!items.length) return res.status(400).json({ error: "Aucune ligne valide à importer.", errors: errors.slice(0, 20) });
      if (kind === "referentiel") {
        const result = await addToReferentiel(items);
        return res.json({ message: `${result.added} pièce(s) ajoutée(s) au référentiel, ${result.skipped} déjà présente(s).`, errors: errors.slice(0, 20) });
      }
      const result = await recordHistory(items);
      return res.json({ message: `${result.added} ligne(s) ajoutée(s) à l'historique, ${result.referentiel} pièce(s) ajoutée(s) au référentiel.`, errors: errors.slice(0, 20) });
    } catch (error) { fail(res, error, "Import impossible"); }
  });

  return { recordHistory, addToReferentiel, historique, optionalHistory };
}
