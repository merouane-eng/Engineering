import { Paged } from "../table/Pager.jsx";
import React, { useMemo, useState } from "react";
import { Printer, Search, QrCode, CheckSquare, XSquare } from "lucide-react";
import { qrDataUrl } from "./qrModel.js";
import { printQrLabels, LABEL_SIZES, sizeHint, labelGeometry } from "./qrLabels.js";
import { localisationName, localisationSite, localisationGroup, groupLocalisations, sortLocalisations } from "../locationModel.js";
import LocalisationOptions from "../LocalisationOptions.jsx";
import "./qr.css";

const isActive = m => !(m.actif === false || m.actif === 0 || m.actif === "0");
export const machineLabelItem = m => ({ code: m.tag, name: m.designation || "", unit: localisationName(m.unite), meta: [localisationSite(m.unite), m.zone].filter(Boolean).join(" · ") });

/* Impression d'étiquettes machines (aussi utilisée par la fenêtre QR d'une machine). */
export function printLabels(machines, size = "medium", options = {}) {
  const list = [...machines].sort((a, b) => String(a.tag).localeCompare(String(b.tag), "fr"));
  return printQrLabels({ kind: "machine", items: list.map(machineLabelItem), qrFor: it => qrDataUrl(it.code), size, title: "Étiquettes QR machines", ...options });
}

/* Onglet « Codes QR » du module Machines : filtres, sélection, taille, exemplaires, planche entamée. */
export default function QrPrintPanel({ machines }) {
  const [f, setF] = useState({ group: "", unit: "", dept: "", zone: "", etat: "actives", q: "" });
  const [selected, setSelected] = useState(() => new Set());
  const [size, setSize] = useState(() => localStorage.getItem("qr_machine_size") || "medium");
  const [copies, setCopies] = useState(1), [skip, setSkip] = useState(0), [onlySel, setOnlySel] = useState(false);
  const set = patch => setF(x => ({ ...x, ...patch }));

  const units = useMemo(() => sortLocalisations(machines.map(m => m.unite)), [machines]);
  const groups = useMemo(() => groupLocalisations(units), [units]);
  const depts = useMemo(() => [...new Set(machines.map(m => m.departement).filter(Boolean))].sort(), [machines]);
  const zones = useMemo(() => [...new Set(machines.filter(m => !f.unit || m.unite === f.unit).map(m => m.zone).filter(Boolean))].sort(), [machines, f.unit]);
  const visible = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return machines.filter(m => (!f.unit || m.unite === f.unit) && (!f.group || localisationGroup(m.unite).id === f.group) && (!f.dept || m.departement === f.dept) && (!f.zone || m.zone === f.zone)
      && (f.etat === "toutes" || (f.etat === "actives" ? isActive(m) : !isActive(m))) && (!onlySel || selected.has(m.tag))
      && (!q || [m.tag, m.designation, m.zone, m.marque, m.modele].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => String(a.tag).localeCompare(String(b.tag), "fr"));
  }, [machines, f, onlySel, selected]);
  const chosen = machines.filter(m => selected.has(m.tag));
  const allVisibleSelected = visible.length > 0 && visible.every(m => selected.has(m.tag));
  const toggle = tag => setSelected(cur => { const next = new Set(cur); next.has(tag) ? next.delete(tag) : next.add(tag); return next; });
  const selectVisible = on => setSelected(cur => { const next = new Set(cur); visible.forEach(m => on ? next.add(m.tag) : next.delete(m.tag)); return next; });
  const g = labelGeometry(size, "machine");
  const total = chosen.length * Math.max(1, Number(copies) || 1) + Math.min(Number(skip) || 0, g.perPage - 1);
  const pages = Math.ceil(total / g.perPage);
  const changeSize = v => { setSize(v); localStorage.setItem("qr_machine_size", v); setSkip(0); };

  return <section className="qr-panel">
    <div className="qr-toolbar">
      <label>Groupe<select value={f.group} onChange={e => set({ group: e.target.value, unit: "", zone: "" })}><option value="">Tous les groupes</option>{groups.map(gr => <option key={gr.id} value={gr.id}>{gr.label}</option>)}</select></label>
      <label>Localisation<select value={f.unit} onChange={e => set({ unit: e.target.value, zone: "" })}><option value="">Toutes</option><LocalisationOptions codes={f.group ? units.filter(u => localisationGroup(u).id === f.group) : units} /></select></label>
      <label>Zone<select value={f.zone} onChange={e => set({ zone: e.target.value })}><option value="">Toutes les zones</option>{zones.map(z => <option key={z} value={z}>{z}</option>)}</select></label>
      {depts.length > 1 && <label>Département<select value={f.dept} onChange={e => set({ dept: e.target.value })}><option value="">Tous</option>{depts.map(d => <option key={d} value={d}>{d}</option>)}</select></label>}
      <label>État<select value={f.etat} onChange={e => set({ etat: e.target.value })}><option value="actives">En service</option><option value="inactives">Inactives</option><option value="toutes">Toutes</option></select></label>
      <label className="qr-search">Recherche<span><Search /><input value={f.q} onChange={e => set({ q: e.target.value })} placeholder="TAG, désignation, marque…" /></span></label>
    </div>

    <div className="qr-actions">
      <button type="button" className="secondary" onClick={() => selectVisible(!allVisibleSelected)} disabled={!visible.length}>
        {allVisibleSelected ? <XSquare /> : <CheckSquare />}{allVisibleSelected ? "Désélectionner le filtre" : "Sélectionner le filtre"} ({visible.length})</button>
      {selected.size > 0 && <><button type="button" className={"secondary" + (onlySel ? " on" : "")} onClick={() => setOnlySel(!onlySel)}>{onlySel ? "Afficher tout" : "Voir la sélection"}</button>
        <button type="button" className="secondary" onClick={() => { setSelected(new Set()); setOnlySel(false); }}>Vider</button></>}
      <span className="qr-count"><QrCode /><b>{chosen.length}</b> machine(s) sélectionnée(s)</span>
    </div>

    <div className="qr-layout">
      <div className="qr-pick"><Paged rows={visible} resetKey={JSON.stringify(f) + onlySel} unit="machine(s)">{pageRows => <div className="qr-list">{pageRows.length ? pageRows.map(m => <label key={m.tag} className={selected.has(m.tag) ? "qr-item on" : "qr-item"}>
        <input type="checkbox" checked={selected.has(m.tag)} onChange={() => toggle(m.tag)} />
        <span><b>{m.tag}</b><small>{m.designation || "—"}</small></span><em>{localisationName(m.unite)}{!isActive(m) ? " · inactive" : ""}</em>
      </label>) : <div className="qr-empty">Aucune machine pour ces filtres.</div>}</div>}</Paged></div>

      <aside className="qr-options">
        <h4>Étiquettes</h4>
        <div className="qr-preview machine"><div className="qp-hd"><i>LOGO</i><b>{localisationName(chosen[0]?.unite || visible[0]?.unite) || "U1"}</b></div><QrCode className="qp-qr" /><strong>{chosen[0]?.tag || visible[0]?.tag || "TAG"}</strong><small>{chosen[0]?.designation || visible[0]?.designation || "Désignation"}</small></div>
        <label>Taille<select value={size} onChange={e => changeSize(e.target.value)}>{Object.entries(LABEL_SIZES).map(([k, s]) => <option key={k} value={k}>{s.label} ({sizeHint(k, "machine")})</option>)}</select></label>
        <div className="qr-optRow"><label>Exemplaires<input type="number" min="1" max="20" value={copies} onChange={e => setCopies(e.target.value)} /></label>
          <label title="Pour réutiliser une planche d'étiquettes déjà entamée">Cases déjà utilisées<input type="number" min="0" max={g.perPage - 1} value={skip} onChange={e => setSkip(e.target.value)} /></label></div>
        <p>{chosen.length ? <><b>{total - Math.min(Number(skip) || 0, g.perPage - 1)}</b> étiquette(s) · <b>{pages}</b> page(s) A4</> : "Cochez les machines à imprimer."}</p>
        <button type="button" className="primary" disabled={!chosen.length} onClick={() => printLabels(chosen, size, { copies, skip })}><Printer /> Imprimer / PDF</button>
        <small>Un aperçu s'ouvre dans un nouvel onglet : imprimez à l'échelle 100 % (« Taille réelle »), sans « Ajuster à la page ».</small>
      </aside>
    </div>
  </section>;
}
