import React, { useEffect, useRef, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import LocalisationOptions from "../LocalisationOptions.jsx";
import { MAX_LINES, duplicateDates, lineHours, nextDate } from "./entryModel.js";
import HoursCalculator from "./HoursCalculator.jsx";
import "./operatingEntry.css";

const duration = hours => {
  const minutes = Math.round(hours * 60);
  return Math.floor(minutes / 60) + " h " + String(minutes % 60).padStart(2, "0");
};

// Ajout Operating Time : une machine, une ligne par jour, un seul enregistrement.
export default function OperatingEntry({ api, context, rows, showCalculator = false, onClose, onSaved, onRefresh }) {
  const lastId = useRef(1);
  const focusId = useRef(null);
  const box = useRef(null);
  const [unit, setUnit] = useState(context.units[0] || "");
  const [machine, setMachine] = useState("");
  const [lines, setLines] = useState([{ id: 1, date_jour: "", hours: "", minutes: "", commentaire: "" }]);
  const [activeId, setActiveId] = useState(1); // dernière ligne touchée : c'est elle que la calculatrice remplit
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const machines = (context.entryMachines || context.machines).filter(item => !unit || item.unite === unit);
  const existing = new Map(rows.filter(row => row.machine === machine).map(row => [row.date_jour, row]));
  const twice = new Set(duplicateDates(lines));
  const total = lines.reduce((sum, line) => sum + lineHours(line), 0);

  const update = (id, patch) => setLines(current => current.map(line => line.id === id ? { ...line, ...patch } : line));
  const add = () => {
    if (lines.length >= MAX_LINES) return;
    const id = ++lastId.current;
    focusId.current = id;
    setLines(current => [...current, { id, date_jour: nextDate(current), hours: "", minutes: "", commentaire: "" }]);
  };
  // Nouvelle ligne : le curseur va directement sur la première case à remplir.
  useEffect(() => {
    if (!focusId.current) return;
    const line = lines.find(item => item.id === focusId.current);
    const field = box.current?.querySelector(`[data-line="${focusId.current}"] ${line?.date_jour ? ".oe-hours" : ".oe-date"} input`);
    focusId.current = null;
    field?.focus();
    field?.closest(".oe-line")?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  // Entrée passe à la ligne suivante au lieu d'enregistrer un formulaire incomplet.
  const onKeyDown = (event, index) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const next = lines[index + 1];
    if (next) box.current?.querySelector(`[data-line="${next.id}"] .oe-hours input`)?.focus();
    else add();
  };

  const save = async event => {
    event.preventDefault();
    if (saving) return;
    setError("");
    if (twice.size) return setError("Date saisie sur plusieurs lignes : " + [...twice].join(", "));
    const over = lines.filter(line => lineHours(line) > 24).map(line => line.date_jour);
    if (over.length) return setError("Heures de marche invalides : " + over.join(", "));
    setSaving(true);
    try {
      await api("/api/operating/lot", {
        method: "POST",
        body: JSON.stringify({
          unite: unit, machine,
          lignes: lines.map(line => ({ date_jour: line.date_jour, heures_marche: lineHours(line), commentaire: line.commentaire, remplacer: existing.has(line.date_jour) }))
        })
      });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
      onRefresh(); // un relevé a pu être ajouté entre-temps : la ligne concernée est alors signalée
    }
  };

  return <div className="modalBack"><form className="modal oe-modal" onSubmit={save}>
    <div className="modalHead"><h3>Ajouter Operating Time</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X /></button></div>
    <div className="formGrid">
      <label>Localisation<select required value={unit} onChange={e => { setUnit(e.target.value); setMachine(""); }}><option value="">Sélectionner...</option><LocalisationOptions codes={context.units} /></select></label>
      <label>Machine<select required value={machine} onChange={e => setMachine(e.target.value)}><option value="">Sélectionner...</option>{machines.map(item => <option key={item.tag} value={item.tag}>{item.tag} — {item.designation || ""}</option>)}</select>{unit && (context.criticalUnits || []).includes(unit) && <small className="criticalFieldHint">Machines critiques uniquement</small>}</label>
    </div>
    {showCalculator && <HoursCalculator lines={lines} target={lines.find(line => line.id === activeId) || lines[0]} onTarget={setActiveId} onApply={update} />}
    <div className="oe-lines" ref={box}>
      {lines.map((line, index) => {
        const old = existing.get(line.date_jour);
        return <div className="oe-line" key={line.id} data-line={line.id} onFocus={() => setActiveId(line.id)}>
          <label className="oe-date"><span>Date</span><input required type="date" value={line.date_jour} onKeyDown={e => onKeyDown(e, index)} onChange={e => update(line.id, { date_jour: e.target.value })} /></label>
          <label className="oe-hours"><span>Heures</span><input required type="number" inputMode="numeric" min="0" max="24" placeholder="0" value={line.hours} onKeyDown={e => onKeyDown(e, index)} onChange={e => update(line.id, { hours: e.target.value })} /></label>
          <label className="oe-minutes"><span>Minutes</span><input type="number" inputMode="numeric" min="0" max="59" placeholder="0" value={line.minutes} onKeyDown={e => onKeyDown(e, index)} onChange={e => update(line.id, { minutes: e.target.value })} /></label>
          <label className="oe-comment"><span>Commentaire</span><input maxLength={2000} value={line.commentaire} onKeyDown={e => onKeyDown(e, index)} onChange={e => update(line.id, { commentaire: e.target.value })} /></label>
          <button type="button" className="oe-remove" aria-label="Supprimer la ligne" title="Supprimer la ligne" disabled={lines.length === 1} onClick={() => setLines(current => current.filter(item => item.id !== line.id))}><Trash2 /></button>
          {twice.has(line.date_jour)
            ? <p className="oe-note oe-bad">Cette date est déjà sur une autre ligne.</p>
            : old && <p className="oe-note"><span>Déjà enregistré ce jour, sera remplacé :</span> <b>{duration(Number(old.heures_marche || 0))}</b></p>}
        </div>;
      })}
    </div>
    <div className="oe-tools">
      <button type="button" className="oe-add" disabled={lines.length >= MAX_LINES} onClick={add}><Plus /> Ajouter une ligne</button>
      <div className="oe-total"><span>Lignes</span> <b>{lines.length}</b> <span>Total</span> <b>{duration(total)}</b></div>
    </div>
    {error && <div className="formError" role="alert">{error}</div>}
    <div className="modalActions"><span className="oe-operator"><span>Saisi par</span> <b data-i18n-skip="">{context.operator}</b></span><button type="button" onClick={onClose}>Annuler</button><button className="primary" type="submit" disabled={saving}><Save /> {saving ? "Enregistrement..." : "Enregistrer"}</button></div>
  </form></div>;
}
