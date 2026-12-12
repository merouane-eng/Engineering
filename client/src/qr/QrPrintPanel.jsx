import React, { useMemo, useState } from "react";
import { qrDataUrl } from "./qrModel.js";
import { localisationName, localisationGroup, groupLocalisations, sortLocalisations } from "../locationModel.js";
import LocalisationOptions from "../LocalisationOptions.jsx";
import "./qr.css";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const SIZES = { medium: { label: "Moyenne · 12 par page (QR ≈ 5,5 cm)", perPage: 12 }, large: { label: "Grande · 6 par page (QR ≈ 8 cm)", perPage: 6 } };

/* Impression sur A4 : les étiquettes sont injectées dans un conteneur dédié, seul visible à l'impression. */
export async function printLabels(machines, size = "medium") {
  const codes = await Promise.all(machines.map(m => qrDataUrl(m.tag)));
  document.getElementById("qr-print-root")?.remove();
  const root = document.createElement("div");
  root.id = "qr-print-root"; root.className = "qr-sheet qr-" + size;
  root.innerHTML = machines.map((m, i) => `<div class="qr-label"><img src="${codes[i]}" alt=""/><div class="qr-tag">${esc(m.tag)}</div><div class="qr-name">${esc(m.designation || "")}</div><div class="qr-loc">${esc(localisationName(m.unite, { withSite: true }))}</div></div>`).join("");
  document.body.appendChild(root);
  document.body.classList.add("qr-printing");
  await Promise.all([...root.querySelectorAll("img")].map(img => img.decode().catch(() => {})));
  const cleanup = () => { document.body.classList.remove("qr-printing"); root.remove(); window.removeEventListener("afterprint", cleanup); };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(() => { if (!window.matchMedia("print").matches) cleanup(); }, 1500);
}

/* Onglet « Codes QR » du module Machines : sélection des machines et impression. */
export default function QrPrintPanel({ machines }) {
  const [unit, setUnit] = useState("");
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [size, setSize] = useState("medium");
  const [busy, setBusy] = useState(false);

  const units = useMemo(() => sortLocalisations(machines.map(m => m.unite)), [machines]);
  const groups = useMemo(() => groupLocalisations(units), [units]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return machines.filter(m => (!unit || m.unite === unit) && (!group || localisationGroup(m.unite).id === group)
      && (!q || [m.tag, m.designation, m.zone].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => String(a.tag).localeCompare(String(b.tag), "fr"));
  }, [machines, unit, group, query]);
  const chosen = machines.filter(m => selected.has(m.tag)).sort((a, b) => String(a.tag).localeCompare(String(b.tag), "fr"));
  const allVisibleSelected = visible.length > 0 && visible.every(m => selected.has(m.tag));

  const toggle = tag => setSelected(current => { const next = new Set(current); next.has(tag) ? next.delete(tag) : next.add(tag); return next; });
  const selectVisible = on => setSelected(current => { const next = new Set(current); visible.forEach(m => on ? next.add(m.tag) : next.delete(m.tag)); return next; });
  const print = async () => { setBusy(true); try { await printLabels(chosen, size); } finally { setBusy(false); } };
  const pages = Math.ceil(chosen.length / SIZES[size].perPage);

  return <section className="qr-panel">
    <div className="qr-toolbar">
      <label>Groupe<select value={group} onChange={e => { setGroup(e.target.value); setUnit(""); }}>
        <option value="">Tous les groupes</option>{groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
      <label>Localisation<select value={unit} onChange={e => setUnit(e.target.value)}>
        <option value="">Toutes les localisations</option><LocalisationOptions codes={group ? units.filter(u => localisationGroup(u).id === group) : units} /></select></label>
      <label className="qr-search">Recherche<input value={query} onChange={e => setQuery(e.target.value)} placeholder="TAG, désignation…" /></label>
      <label>Taille des étiquettes<select value={size} onChange={e => setSize(e.target.value)}>
        {Object.entries(SIZES).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}</select></label>
    </div>
    <div className="qr-actions">
      <button type="button" className="secondary" onClick={() => selectVisible(!allVisibleSelected)} disabled={!visible.length}>
        {allVisibleSelected ? "Désélectionner" : "Tout sélectionner"} ({visible.length}{unit ? " · " + localisationName(unit, { withSite: true }) : ""})</button>
      {selected.size > 0 && <button type="button" className="secondary" onClick={() => setSelected(new Set())}>Vider la sélection</button>}
      <span className="qr-count"><b>{chosen.length}</b> machine(s) sélectionnée(s){chosen.length ? " · " + pages + " page(s) A4" : ""}</span>
      <button type="button" className="primary" disabled={!chosen.length || busy} onClick={print}>{busy ? "Préparation…" : "Imprimer les QR codes"}</button>
    </div>
    <div className="qr-list">{visible.length ? visible.map(m => <label key={m.tag} className={selected.has(m.tag) ? "qr-item on" : "qr-item"}>
      <input type="checkbox" checked={selected.has(m.tag)} onChange={() => toggle(m.tag)} />
      <span><b>{m.tag}</b><small>{m.designation || "—"}</small></span><em>{localisationName(m.unite, { withSite: true })}</em>
    </label>) : <div className="qr-empty">Aucune machine pour ces filtres.</div>}</div>
  </section>;
}
