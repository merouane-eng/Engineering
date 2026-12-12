import React, { useEffect, useMemo, useRef, useState } from "react";
import { localisationName } from "../locationModel.js";

const fold = value => String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Recherche des machines par tag ou nom : les machines de la localisation choisie
// apparaissent d'abord, puis celles des autres localisations autorisées.
export function searchMachines(machines, query, unite = "", limit = 40) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const rows = (machines || []).filter(m => {
    const text = fold(`${m.tag} ${m.designation || ""}`);
    return words.every(word => text.includes(word));
  });
  const rank = m => (unite && m.unite === unite ? 0 : 1) * 10 + (words.length && fold(m.tag).startsWith(words[0]) ? 0 : 1);
  return rows.sort((a, b) => rank(a) - rank(b) || String(a.tag).localeCompare(String(b.tag))).slice(0, limit);
}

export default function MachineCombo({ machines, unite, value, onSelect }) {
  const selected = machines.find(m => m.tag === value);
  const label = selected ? `${selected.tag} — ${selected.designation || ""}` : value || "";
  const [query, setQuery] = useState(label);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  useEffect(() => { if (!open) setQuery(label); }, [label, open]);
  useEffect(() => {
    const close = event => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const typed = open && query !== label ? query : "";
  const results = useMemo(() => searchMachines(typed ? machines : machines.filter(m => !unite || m.unite === unite), typed, unite), [machines, typed, unite]);
  const choose = machine => { onSelect(machine); setQuery(`${machine.tag} — ${machine.designation || ""}`); setOpen(false); };
  const onKey = event => {
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, results.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (event.key === "Enter" && open) { event.preventDefault(); if (results[active]) choose(results[active]); }
    else if (event.key === "Escape") setOpen(false);
  };
  return <div className="pf-combo" ref={box}>
    <input required value={query} placeholder="Tapez le tag ou le nom de la machine..." autoComplete="off"
      onFocus={event => { setOpen(true); setActive(0); event.target.select(); }}
      onChange={event => { setQuery(event.target.value); setOpen(true); setActive(0); if (value) onSelect(null); }}
      onKeyDown={onKey} role="combobox" aria-expanded={open} aria-label="Machine"/>
    {open && <ul className="pf-comboList" role="listbox">
      {results.map((m, index) => <li key={m.tag} role="option" aria-selected={index === active} className={index === active ? "active" : ""}
        onMouseDown={event => { event.preventDefault(); choose(m); }} onMouseEnter={() => setActive(index)}>
        <b>{m.tag}</b><span>{m.designation || "—"}</span><small>{localisationName(m.unite, { withSite: true })}</small>
      </li>)}
      {!results.length && <li className="pf-comboEmpty">Aucune machine trouvée</li>}
    </ul>}
  </div>;
}
