import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Save, Search, ShieldAlert, X } from "lucide-react";
import LocalisationOptions from "../LocalisationOptions.jsx";
import { groupLocalisations, localisationName } from "../locationModel.js";
import { countsByUnit, criticalChanges, criticalTags, filterMachines } from "./criticalModel.js";
import "./criticalMachines.css";

const VIEWS = [["all", "Toutes"], ["critical", "Critiques"], ["other", "Non critiques"]];
const nameOf = code => localisationName(code, { withSite: true });

export function CriticalMachinesButton({ count, onClick }) {
  return <button type="button" className="cm-open" onClick={onClick}>
    <span className="cm-openIcon" aria-hidden="true"><ShieldAlert /></span>
    <span>Machines critiques</span>
    {count > 0 && <b className="cm-openCount">{count}</b>}
  </button>;
}

export default function CriticalMachines({ api, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [unit, setUnit] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [query, setQuery] = useState("");
  const [view, setView] = useState("all");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const dialog = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    api("/api/operating/critiques").then(result => {
      const present = new Set(result.machines.map(m => m.unite).filter(Boolean));
      setData(result);
      setSelected(criticalTags(result.machines));
      setUnit(groupLocalisations([...present]).flatMap(g => g.items)[0] || "");
    }).catch(err => setError(err.message));
    dialog.current?.focus();
  }, []);

  const machines = data?.machines || [];
  const units = useMemo(() => [...new Set(machines.map(m => m.unite).filter(Boolean))], [data]);
  const counts = useMemo(() => countsByUnit(machines, selected), [data, selected]);
  const changes = useMemo(() => criticalChanges(machines, selected), [data, selected]);
  const shown = useMemo(() => filterMachines(machines, { unit, query, view, selected }), [data, unit, query, view, selected]);
  const current = counts.get(unit) || { total: 0, critical: 0 };
  const dirty = changes.count > 0;

  const update = change => {
    if (saving) return;
    setSaved(false); setLeaving(false);
    setSelected(previous => { const next = new Set(previous); change(next); return next; });
  };
  const toggle = tag => update(next => next.has(tag) ? next.delete(tag) : next.add(tag));
  const openUnit = code => { setUnit(code); setQuery(""); setView("all"); list.current?.scrollTo?.({ top: 0 }); };
  const close = () => { if (saving) return; if (dirty && !leaving) setLeaving(true); else onClose(); };

  const save = async () => {
    setSaving(true); setError(""); setLeaving(false);
    const done = new Set();
    try {
      for (const unite of changes.units) {
        const tags = machines.filter(m => m.unite === unite && selected.has(m.tag)).map(m => m.tag);
        await api("/api/operating/critiques", { method: "PUT", body: JSON.stringify({ unite, tags }) });
        done.add(unite);
      }
      setSaved(true);
    } catch (err) { setError(err.message); }
    // Les localisations déjà enregistrées ne sont plus « modifiées », même si une suivante a échoué.
    if (done.size) {
      setData(value => ({ ...value, machines: value.machines.map(m => done.has(m.unite) ? { ...m, critique: selected.has(m.tag) } : m) }));
      onSaved?.();
    }
    setSaving(false);
  };

  return <div className="modalBack">
    <div className="modal cm-modal" role="dialog" aria-modal="true" aria-labelledby="cm-title" tabIndex={-1} ref={dialog}
      onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}>
      <header className="cm-head">
        <span className="cm-headIcon" aria-hidden="true"><ShieldAlert /></span>
        <div><h3 id="cm-title">Machines critiques</h3><p>Seules ces machines sont proposées à la saisie Operating Time.</p></div>
        <button type="button" className="iconButton" aria-label="Fermer" onClick={close}><X /></button>
      </header>
      {error && <div className="formError" role="alert">{error}</div>}
      {!data && !error && <div className="empty">Chargement...</div>}
      {data && <div className="cm-body">
        <nav className="cm-units" aria-label="Localisations">
          {groupLocalisations(units).map(group => <div key={group.id} className="cm-group">
            <h4>{group.label}</h4>
            {group.items.map(code => { const c = counts.get(code) || { total: 0, critical: 0 };
              return <button key={code} type="button" className={"cm-unit" + (code === unit ? " active" : "")} aria-current={code === unit ? "true" : undefined} onClick={() => openUnit(code)}>
                <span>{nameOf(code)}</span>
                {changes.units.includes(code) && <i className="cm-dot" title="Modification non enregistrée" />}
                <b className={c.critical ? "on" : ""}>{c.critical}/{c.total}</b>
              </button>; })}
          </div>)}
        </nav>
        <section className="cm-main">
          <label className="cm-unitSelect">Localisation
            <select value={unit} onChange={event => openUnit(event.target.value)}><LocalisationOptions codes={units} label={code => `${nameOf(code)} · ${counts.get(code)?.critical || 0}/${counts.get(code)?.total || 0}`} /></select>
          </label>
          <div className="cm-tools">
            <div className="cm-search"><Search aria-hidden="true" /><input type="search" value={query} aria-label="Rechercher une machine" placeholder="Tag, désignation..." onChange={event => setQuery(event.target.value)} /></div>
            <div className="cm-views" role="group" aria-label="Afficher">
              {VIEWS.map(([key, label]) => <button key={key} type="button" className={view === key ? "active" : ""} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>)}
            </div>
          </div>
          <div className="cm-summary">
            <span><strong>{current.critical}</strong> <span>{`sur ${current.total} machine(s) critique(s)`}</span></span>
            <span className="cm-bulk">
              <button type="button" disabled={!shown.some(m => !selected.has(m.tag))} onClick={() => update(next => shown.forEach(m => next.add(m.tag)))}>Tout cocher</button>
              <button type="button" disabled={!shown.some(m => selected.has(m.tag))} onClick={() => update(next => shown.forEach(m => next.delete(m.tag)))}>Tout décocher</button>
            </span>
          </div>
          {current.total > 0 && current.critical === 0 && <p className="cm-note">Aucune machine cochée ici : toutes les machines de cette localisation restent proposées à la saisie.</p>}
          <div className="cm-list" ref={list}>
            {shown.map(m => { const on = selected.has(m.tag);
              return <label key={m.tag} className={"cm-item" + (on ? " on" : "")}>
                <input type="checkbox" checked={on} disabled={saving} onChange={() => toggle(m.tag)} />
                <span className="cm-check" aria-hidden="true"><Check /></span>
                <span className="cm-text"><strong>{m.tag}</strong><span>{m.designation || "—"}</span></span>
                {m.departement && <small>{m.departement}</small>}
              </label>; })}
            {!shown.length && <div className="empty">Aucune machine</div>}
          </div>
        </section>
      </div>}
      <footer className="cm-foot">
        <span className={"cm-status" + (leaving || dirty ? " dirty" : saved ? " saved" : "")} role="status">
          {leaving ? "Quitter sans enregistrer ?" : dirty ? `${changes.count} modification(s) non enregistrée(s)` : saved ? "Modifications enregistrées" : ""}
        </span>
        {leaving
          ? <><button type="button" onClick={() => setLeaving(false)}>Continuer</button><button type="button" className="cm-leave" onClick={onClose}>Quitter</button></>
          : <><button type="button" disabled={saving} onClick={close}>Fermer</button><button type="button" className="primary" disabled={!dirty || saving} onClick={save}><Save /> <span>{saving ? "Enregistrement..." : "Enregistrer"}</span></button></>}
      </footer>
    </div>
  </div>;
}
