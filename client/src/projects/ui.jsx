// Composants communs du module Gestion de projets (badges, fenêtres, champs, confirmation).
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { labelOf, toneOf } from "./projectModel.js";

export const J = body => JSON.stringify(body);

export function Badge({ list, value, tone, children, title }) {
  const t = tone || (list ? toneOf(list, value) : "muted");
  return <span className={"prj-badge " + t} title={title}>{children ?? (list ? labelOf(list, value) : value)}</span>;
}

export function Progress({ value, planned, tone, slim }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const p = planned == null ? null : Math.max(0, Math.min(100, Number(planned)));
  const t = tone || (v >= 100 ? "ok" : p != null && v < p - 10 ? "bad" : p != null && v < p ? "warn" : "accent");
  return <span className={"prj-progress " + t + (slim ? " slim" : "")} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}
    title={"Réel " + Math.round(v) + " %" + (p != null ? " · planifié " + Math.round(p) + " %" : "")}>
    <i style={{ width: v + "%" }} />{p != null && <b style={{ left: p + "%" }} />}
  </span>;
}

export function Modal({ title, subtitle, onClose, children, footer, size = "md", icon: Icon }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = e => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    const first = ref.current?.querySelector("input,select,textarea,button:not(.prj-modalClose)");
    first?.focus?.();
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, []);
  return <div className="prj-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div className={"prj-modal " + size} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
      <header>{Icon && <span className="prj-modalIcon"><Icon /></span>}<div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
        <button type="button" className="prj-modalClose" onClick={onClose} aria-label="Fermer"><X /></button></header>
      <div className="prj-modalBody">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  </div>;
}

export function useConfirm() {
  const [state, setState] = useState(null);
  const ask = (message, { title = "Confirmer", danger = true, confirm = "Confirmer" } = {}) => new Promise(resolve => setState({ message, title, danger, confirm, resolve }));
  const close = ok => { state?.resolve(ok); setState(null); };
  const node = state && <Modal title={state.title} onClose={() => close(false)} size="sm"
    footer={<><button type="button" className="prj-btn" onClick={() => close(false)}>Annuler</button>
      <button type="button" className={"prj-btn " + (state.danger ? "danger" : "go")} onClick={() => close(true)}>{state.confirm}</button></>}>
    <p className="prj-confirmText">{state.message}</p></Modal>;
  return [node, ask];
}

export function Field({ label, required, hint, children, wide, error }) {
  return <label className={"prj-field" + (wide ? " wide" : "") + (error ? " invalid" : "")}>
    <span>{label}{required && <em aria-hidden="true"> *</em>}</span>{children}{hint && <small>{hint}</small>}{error && <small className="err">{error}</small>}
  </label>;
}

export function PersonSelect({ people, value, onChange, placeholder = "— Non affecté —", disabled }) {
  return <select value={value || ""} onChange={e => onChange(e.target.value || null)} disabled={disabled}>
    <option value="">{placeholder}</option>
    {people.map(p => <option key={p.id} value={p.id}>{p.nom}{p.fonction ? " — " : ""}{p.fonction}</option>)}
  </select>;
}

// Choix de plusieurs personnes : recherche (nom, fonction, service), puis ajout une par une.
// La liste reste ouverte après un choix ; un second clic retire la personne.
const plain = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PICKER_MAX = 50;
export function PeoplePicker({ label, hint, people, value, onChange }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const id = useId(), input = useRef(null), listRef = useRef(null);
  const byId = useMemo(() => new Map(people.map(p => [p.id, p])), [people]);
  const found = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    return people.filter(p => { const text = plain([p.nom, p.fonction, p.service].join(" ")); return words.every(w => text.includes(w)); });
  }, [people, q]);
  const shown = found.slice(0, PICKER_MAX);
  useEffect(() => { if (open) listRef.current?.querySelector(".active")?.scrollIntoView({ block: "nearest" }); }, [active, open]);
  const toggle = p => { onChange(value.includes(p.id) ? value.filter(x => x !== p.id) : [...value, p.id]); input.current?.focus(); };
  const pick = p => { toggle(p); if (q) { setQ(""); setActive(0); } };
  const onKey = e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setActive(i => Math.max(0, Math.min(shown.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter") { e.preventDefault(); if (open && shown[active]) pick(shown[active]); }
    else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
    else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
  };
  return <div className="prj-field wide prj-picker" role="group" aria-labelledby={id + "l"} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <span id={id + "l"}>{label}{value.length > 0 && <b>{value.length + " sélectionnée(s)"}</b>}</span>
    {value.length > 0 && <ul className="prj-pickChips">{value.map(x => { const p = byId.get(x); return <li key={x}>
      <Avatar name={p?.nom || "?"} size={24} /><span data-i18n-skip="">{p?.nom || "?"}</span>
      <button type="button" aria-label={"Retirer " + (p?.nom || "")} onClick={() => { onChange(value.filter(y => y !== x)); input.current?.focus({ preventScroll: true }); setOpen(false); }}><X /></button></li>; })}</ul>}
    <div className="prj-pickBox">
      <Search className="ico" /><input ref={input} type="text" value={q} autoComplete="off" placeholder="Nom, fonction ou service…" role="combobox" aria-labelledby={id + "l"} aria-expanded={open} aria-controls={id}
        aria-autocomplete="list" aria-activedescendant={open && shown[active] ? id + "-" + active : undefined}
        onChange={e => { setQ(e.target.value); setActive(0); setOpen(true); }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKey} />
      {open && <ul id={id} ref={listRef} className="prj-pickList" role="listbox" aria-multiselectable="true" onMouseDown={e => e.preventDefault()}>
        {shown.map((p, i) => { const on = value.includes(p.id); return <li key={p.id} id={id + "-" + i} role="option" aria-selected={on} className={(on ? "on" : "") + (i === active ? " active" : "")}
          onMouseMove={() => setActive(i)} onClick={() => pick(p)}><Avatar name={p.nom} size={30} /><span><strong data-i18n-skip="">{p.nom}</strong><small>{[p.fonction, p.service].filter(Boolean).join(" · ")}</small></span>{on && <Check />}</li>; })}
        {!shown.length && <li className="none" role="presentation">Aucune personne trouvée.</li>}
        {found.length > shown.length && <li className="none" role="presentation">Précisez la recherche pour voir les autres personnes.</li>}
      </ul>}
    </div>
    {hint && <small>{hint}</small>}
  </div>;
}

export function Select({ list, value, onChange, empty, disabled }) {
  return <select value={value ?? ""} onChange={e => onChange(e.target.value || null)} disabled={disabled}>
    {empty !== undefined && <option value="">{empty}</option>}
    {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>;
}

export function usePeople(ctx) {
  return useMemo(() => new Map((ctx?.people || []).map(p => [p.id, p])), [ctx]);
}
export const personLabel = (map, id) => (id && map.get(id)?.nom) || (id ? "Personne inactive" : "—");
export const initials = name => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

export function Avatar({ name, size = 26 }) {
  const hue = [...String(name || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return <span className="prj-avatar" style={{ width: size, height: size, fontSize: size * .4, "--h": hue }} title={name}>{initials(name)}</span>;
}

export function useDebounced(value, delay = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return v;
}

export function Empty({ icon: Icon, title, children, action }) {
  return <div className="prj-empty">{Icon && <span><Icon /></span>}<strong>{title}</strong>{children && <p>{children}</p>}{action}</div>;
}

export async function download(path, filename) {
  const token = localStorage.getItem("engineering_token");
  const response = await fetch(path, { headers: token ? { Authorization: "Bearer " + token } : {} });
  if (!response.ok) { const b = await response.json().catch(() => ({})); throw new Error(b.error || "Téléchargement impossible"); }
  const blob = await response.blob(), url = URL.createObjectURL(blob), a = document.createElement("a");
  const cd = response.headers.get("Content-Disposition") || "";
  a.href = url; a.download = cd.match(/filename="([^"]+)"/)?.[1] || filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Formulaire générique : état local, champs décrits par une liste.
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const set = (k, v) => setValues(prev => ({ ...prev, [k]: v }));
  const bind = k => ({ value: values[k] ?? "", onChange: e => set(k, e.target.type === "checkbox" ? e.target.checked : e.target.value) });
  return { values, set, bind, setValues };
}
