import React, { useRef, useState } from "react";
import { Calculator, ChevronDown, ChevronUp, Eraser, Plus } from "lucide-react";
import { addToLine, clockDiff, clockMinutes, clockText } from "./entryModel.js";

const FOLDED = "engineering_operating_calc_reduite";

// Calculatrice du formulaire Operating Time : fin - début = durée, reportée sur la ligne choisie.
export default function HoursCalculator({ lines, target, onTarget, onApply }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [folded, setFolded] = useState(() => localStorage.getItem(FOLDED) === "1");
  const startField = useRef(null);
  const endField = useRef(null);

  const diff = clockDiff(start, end);
  const next = diff === null ? null : addToLine(target, diff);
  const overnight = diff !== null && clockMinutes(end) < clockMinutes(start);
  const invalid = value => value !== "" && value.replace(/\D/g, "").length >= 3 && clockMinutes(value) === null;

  // Le clavier numérique du téléphone n'a pas les deux-points : 1500 devient 15:00.
  const typed = (value, set) => set(/^\d{4}$/.test(value) ? value.slice(0, 2) + ":" + value.slice(2) : value);
  const tidy = (value, set) => { const minutes = clockMinutes(value); if (minutes !== null) set(clockText(minutes)); };

  const apply = () => {
    if (!diff || !next) return;
    onApply(target.id, next);
    setStart(""); setEnd("");
    startField.current?.focus();
  };
  const clear = () => { setStart(""); setEnd(""); startField.current?.focus(); };
  // Choix gardé sur cet appareil : réduite, elle le reste à la prochaine saisie.
  const fold = () => { localStorage.setItem(FOLDED, folded ? "0" : "1"); setFolded(!folded); };
  // Entrée ne doit jamais enregistrer le formulaire depuis la calculatrice.
  const onKeyDown = event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (event.target === startField.current) endField.current?.focus();
    else apply();
  };
  const field = (value, set, ref) => <input ref={ref} type="text" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="00:00" value={value}
    aria-invalid={invalid(value)} onKeyDown={onKeyDown} onChange={e => typed(e.target.value, set)} onBlur={() => tidy(value, set)} />;

  return <section className="oe-calc" aria-labelledby="oe-calc-title">
    <div className="oe-calcHead">
      <h4 id="oe-calc-title"><Calculator /> <span>Calculatrice d'heures</span></h4>
      {!folded && <button type="button" disabled={!start && !end} onClick={clear}><Eraser /> <span>Vider</span></button>}
      <button type="button" aria-expanded={!folded} onClick={fold}>{folded ? <><ChevronDown /> <span>Agrandir</span></> : <><ChevronUp /> <span>Réduire</span></>}</button>
    </div>
    {!folded && <><div className="oe-calcRow">
      <label><span>Début</span>{field(start, setStart, startField)}</label>
      <label><span>Fin</span>{field(end, setEnd, endField)}</label>
      <div className="oe-calcResult"><span>Durée</span><output aria-live="polite">{diff === null ? "--:--" : clockText(diff)}</output></div>
      {lines.length > 1 && <label className="oe-calcTarget"><span>Ligne à remplir</span><select value={target.id} onChange={e => onTarget(Number(e.target.value))}>
        {lines.map((line, index) => <option key={line.id} value={line.id}>{index + 1}{line.date_jour ? " — " + line.date_jour.split("-").reverse().join("/") : ""}</option>)}
      </select></label>}
      <button type="button" className="oe-calcApply" disabled={!diff || !next} onClick={apply}><Plus /> <span>Ajouter à la ligne</span></button>
    </div>
    {invalid(start) || invalid(end)
      ? <p className="oe-note oe-bad">Heure invalide : utilisez le format hh:mm.</p>
      : diff !== null && !next ? <p className="oe-note oe-bad">Le total de la ligne dépasserait 24 heures.</p>
      : overnight && <p className="oe-note">Fin comptée le lendemain.</p>}</>}
  </section>;
}
