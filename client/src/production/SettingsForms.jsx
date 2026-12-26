import React, { useState } from "react";
import { Save, X } from "lucide-react";
import MachineCombo from "../failure/MachineCombo.jsx";
import { UNITES_COMPTEES, lireCadence } from "./trsModel.js";
import { cadenceAffichee } from "./format.js";

function Fenetre({ titre, onClose, envoyer, children }) {
  const [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    if (saving) return;
    setError(""); setSaving(true);
    try { await envoyer(); } catch (e) { setError(e.message); setSaving(false); }
  };
  return <div className="modalBack"><form className="modal trs-modal small" onSubmit={save}>
    <div className="modalHead"><h3>{titre}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X /></button></div>
    {children}
    {error && <div className="formError" role="alert">{error}</div>}
    <div className="modalActions"><button type="button" onClick={onClose}>Annuler</button><button className="primary" type="submit" disabled={saving}><Save /> {saving ? "Enregistrement..." : "Enregistrer"}</button></div>
  </form></div>;
}

export function CadenceForm({ api, context, row, onClose, onSaved }) {
  const [d, setD] = useState(row ? { ...row, cadence: String(Math.round(cadenceAffichee(row) * 10000) / 10000) } : { machine_tag: "", produit: "", cadence: "", cadence_base: "h", unite_comptee: "unités" });
  const set = patch => setD(current => ({ ...current, ...patch }));
  const machines = row && !context.machines.some(m => m.tag === row.machine_tag) ? [{ tag: row.machine_tag, designation: "", unite: "" }, ...context.machines] : context.machines;
  const envoyer = async () => {
    const lu = lireCadence({ ...d, cadence_heure: d.cadence === "" ? "" : Number(d.cadence) * (d.cadence_base === "min" ? 60 : 1) });
    if (lu.error) throw new Error(lu.error);
    await api("/api/production/cadences" + (row ? "/" + row.id : ""), { method: row ? "PUT" : "POST", body: JSON.stringify(lu.row) });
    onSaved();
  };
  return <Fenetre titre={row ? "Modifier la cadence" : "Ajouter une cadence"} onClose={onClose} envoyer={envoyer}>
    <div className="formGrid trs-form">
      <div className="trs-field wide"><span>Machine</span><MachineCombo machines={machines} value={d.machine_tag} onSelect={m => set({ machine_tag: m?.tag || "" })} /></div>
      <label className="wide">Produit<input required maxLength={160} data-i18n-skip="" value={d.produit} onChange={e => set({ produit: e.target.value })} /></label>
      <div className="trs-field"><span>Cadence nominale</span><div className="trs-pair"><input required type="number" inputMode="decimal" min="0" step="any" aria-label="Cadence nominale" value={d.cadence} onChange={e => set({ cadence: e.target.value })} /><select aria-label="Base de la cadence" value={d.cadence_base} onChange={e => set({ cadence_base: e.target.value })}><option value="h">par heure</option><option value="min">par minute</option></select></div></div>
      <label>Unité comptée<select value={d.unite_comptee} onChange={e => set({ unite_comptee: e.target.value })}>{UNITES_COMPTEES.map(u => <option key={u} value={u}>{u}</option>)}</select></label>
    </div>
  </Fenetre>;
}

export function ObjectifForm({ api, objectif, onClose, onSaved }) {
  const [value, setValue] = useState(String(objectif));
  return <Fenetre titre="Objectif TRS" onClose={onClose} envoyer={async () => { await api("/api/production/objectif", { method: "PUT", body: JSON.stringify({ objectif_trs: Number(value) }) }); onSaved(); }}>
    <div className="formGrid trs-form"><label className="wide">Objectif TRS en %<input required type="number" inputMode="decimal" min="1" max="100" step="0.1" value={value} onChange={e => setValue(e.target.value)} /><small>Le même pour toutes les machines</small></label></div>
  </Fenetre>;
}
