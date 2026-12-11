import React, { useEffect, useMemo, useRef, useState } from "react";
import { permissionAllowed, isAdmin } from "../accessPolicy.js";
import "./parts.css";

const token = () => localStorage.getItem("engineering_token");
const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};
const toBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
  reader.onerror = () => reject(new Error("Lecture du fichier impossible."));
  reader.readAsDataURL(file);
});
const PAGE = 25;

/* Référentiel et historique des pièces de rechange, par machine ou pour tout le parc. */
export default function MachinePartsPanel({ api, user, machines, machine, onMachine }) {
  const [tab, setTab] = useState("referentiel");
  const [rows, setRows] = useState({ referentiel: [], historique: [] });
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState(null);
  const picker = useRef(null);
  const canEdit = permissionAllowed(user, "machines", "edit");
  const canDelete = isAdmin(user);

  const load = async () => {
    setLoading(true);
    const suffix = machine ? "?machine=" + encodeURIComponent(machine) : "";
    try {
      const [referentiel, historique] = await Promise.all([
        api("/api/machine-pieces/referentiel" + suffix), api("/api/machine-pieces/historique" + suffix)]);
      setRows({ referentiel, historique });
    } catch (e) { setMessage({ error: true, text: e.message }); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); setPage(0); }, [machine]);
  useEffect(() => setPage(0), [tab, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows[tab] || [];
    return q ? list.filter(r => [r.machine, r.designation, r.nom, r.reference, r.wo, r.technicien, r.source].join(" ").toLowerCase().includes(q)) : list;
  }, [rows, tab, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const visible = filtered.slice(page * PAGE, page * PAGE + PAGE);

  const download = async template => {
    setBusy(template ? "template" : "export"); setMessage(null);
    try {
      const params = new URLSearchParams();
      if (machine && !template) params.set("machine", machine);
      if (template) params.set("template", "1");
      const response = await fetch("/api/machine-pieces/" + tab + "/excel?" + params, { headers: { Authorization: "Bearer " + token() } });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Export impossible.");
      const day = new Date().toISOString().slice(0, 10);
      saveBlob(await response.blob(), "Pieces_" + (tab === "referentiel" ? "referentiel" : "historique") + (template ? "_modele" : "_" + (machine || "parc") + "_" + day) + ".xlsx");
    } catch (e) { setMessage({ error: true, text: e.message }); }
    finally { setBusy(""); }
  };
  const importFile = async event => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 3 * 1024 * 1024) { setMessage({ error: true, text: "Choisir un fichier .xlsx de 3 Mo maximum." }); return; }
    setBusy("import"); setMessage(null);
    try {
      const result = await api("/api/machine-pieces/" + tab + "/import", { method: "POST", body: JSON.stringify({ file: await toBase64(file) }) });
      setMessage({ text: result.message, errors: result.errors || [] });
      await load();
    } catch (e) { setMessage({ error: true, text: e.message }); }
    finally { setBusy(""); }
  };
  const addReferentiel = async event => {
    event.preventDefault();
    try {
      await api("/api/machine-pieces/referentiel", { method: "POST", body: JSON.stringify(form) });
      setForm(null); setMessage({ text: "Pièce ajoutée au référentiel de " + form.machine + "." }); load();
    } catch (e) { setMessage({ error: true, text: e.message }); }
  };
  const removeLink = async row => {
    if (!window.confirm(`Supprimer « ${row.nom} » du référentiel de ${row.machine} ?\n\nLa pièce sera aussi retirée de l'historique et des pannes / PM où elle a été saisie pour cette machine.`)) return;
    try { const result = await api("/api/machine-pieces/referentiel/" + row.id, { method: "DELETE" }); setMessage({ text: result.message }); load(); }
    catch (e) { setMessage({ error: true, text: e.message }); }
  };
  const removeHistory = async row => {
    if (!window.confirm(`Supprimer « ${row.nom} » (${row.date_utilisation}, ${row.machine}) de l'historique ?\n\nElle sera aussi retirée de la ${row.source === "PM" ? "PM" : row.source === "Panne" ? "panne " + (row.wo || "") : "ligne importée"}.`)) return;
    try { const result = await api("/api/machine-pieces/historique/" + encodeURIComponent(row.uid), { method: "DELETE" }); setMessage({ text: result.message }); load(); }
    catch (e) { setMessage({ error: true, text: e.message }); }
  };

  const counts = { referentiel: rows.referentiel.length, historique: rows.historique.length };
  return <section className="machineParts2">
    <div className="mp-head">
      <div className="mp-tabs" role="tablist">
        <button type="button" className={tab === "referentiel" ? "active" : ""} onClick={() => setTab("referentiel")}>Référentiel <b>{counts.referentiel}</b></button>
        <button type="button" className={tab === "historique" ? "active" : ""} onClick={() => setTab("historique")}>Historique <b>{counts.historique}</b></button>
      </div>
      <div className="mp-filters">
        <label>Machine<select value={machine || ""} onChange={e => onMachine(e.target.value)}>
          <option value="">Tout le parc</option>
          {machines.map(m => <option key={m.tag} value={m.tag}>{m.tag}{m.designation ? " — " + m.designation : ""}</option>)}
        </select></label>
        <label>Recherche<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Pièce, référence, WO…" /></label>
      </div>
    </div>
    <div className="mp-actions">
      <span className="mp-intro">{tab === "referentiel"
        ? "Pièces prévues pour la machine. Une pièce utilisée en panne ou en PM y est ajoutée automatiquement."
        : "Toutes les pièces consommées : pannes, PM et lignes importées."}</span>
      <div>
        {canEdit && tab === "referentiel" && <button type="button" className="secondary" onClick={() => setForm({ machine: machine || "", nom: "", reference: "", description: "" })}>＋ Ajouter une pièce</button>}
        <button type="button" className="secondary" disabled={Boolean(busy)} onClick={() => download(false)}>{busy === "export" ? "Export…" : "⭳ Exporter Excel"}</button>
        {canEdit && <>
          <button type="button" className="secondary" disabled={Boolean(busy)} onClick={() => download(true)}>Modèle d'import</button>
          <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => picker.current?.click()}>{busy === "import" ? "Import…" : "⭱ Importer Excel"}</button>
          <input ref={picker} hidden type="file" accept=".xlsx" onChange={importFile} />
        </>}
      </div>
    </div>
    {message && <div className={message.error ? "mp-msg error" : "mp-msg"}>{message.text}
      {message.errors?.length > 0 && <ul>{message.errors.slice(0, 8).map(err => <li key={err.line + err.message}>Ligne {err.line} : {err.message}</li>)}</ul>}</div>}
    <div className="mp-table">
      {loading ? <div className="mp-empty">Chargement…</div> : !filtered.length ? <div className="mp-empty">{tab === "referentiel" ? "Aucune pièce dans le référentiel." : "Aucune pièce dans l'historique."}</div> :
        tab === "referentiel" ? <table><thead><tr><th>Machine</th><th>Pièce</th><th>Référence</th><th>Description</th><th>Utilisations</th><th>Dernière utilisation</th>{canDelete && <th></th>}</tr></thead>
          <tbody>{visible.map(r => <tr key={r.id}><td><b>{r.machine}</b><small>{r.designation}</small></td><td>{r.nom}</td><td>{r.reference || "—"}</td><td>{r.description || "—"}</td>
            <td>{r.utilisations || 0}</td><td>{r.derniere_utilisation || "—"}</td>{canDelete && <td><button type="button" className="dangerText" onClick={() => removeLink(r)}>Supprimer</button></td>}</tr>)}</tbody></table>
        : <table><thead><tr><th>Date</th><th>Machine</th><th>Origine</th><th>WO</th><th>Pièce</th><th>Référence</th><th>Qté</th><th>Technicien</th>{canDelete && <th></th>}</tr></thead>
          <tbody>{visible.map(r => <tr key={r.uid}><td>{r.date_utilisation || "—"}</td><td><b>{r.machine}</b><small>{r.designation}</small></td>
            <td><span className={"mp-src mp-" + String(r.source).toLowerCase()}>{r.source}</span></td><td>{r.wo || "—"}</td><td>{r.nom}</td><td>{r.reference || "—"}</td><td>{r.quantite}</td><td>{r.technicien || "—"}</td>{canDelete && <td><button type="button" className="dangerText" onClick={() => removeHistory(r)}>Supprimer</button></td>}</tr>)}</tbody></table>}
    </div>
    {pages > 1 && <div className="mp-pager"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button><span>{page + 1} / {pages} · {filtered.length} lignes</span><button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>›</button></div>}
    {form && <div className="modalBack"><form className="modal" onSubmit={addReferentiel}>
      <div className="modalHead"><h3>Ajouter une pièce au référentiel</h3><button type="button" className="iconButton" onClick={() => setForm(null)}>✕</button></div>
      <div className="formGrid">
        <label>Machine<select required value={form.machine} onChange={e => setForm({ ...form, machine: e.target.value })}><option value="">Sélectionner…</option>{machines.map(m => <option key={m.tag} value={m.tag}>{m.tag}{m.designation ? " — " + m.designation : ""}</option>)}</select></label>
        <label>Nom de la pièce<input required value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></label>
        <label>Référence<input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })} /></label>
        <label>Description<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      </div>
      <div className="modalActions"><button type="button" onClick={() => setForm(null)}>Annuler</button><button className="primary" type="submit">Ajouter</button></div>
    </form></div>}
  </section>;
}
