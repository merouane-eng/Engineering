// Composants communs du module Gestion de projets (badges, fenêtres, champs, confirmation).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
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
    {people.map(p => <option key={p.id} value={p.id}>{p.nom}{p.fonction ? " — " + p.fonction : ""}</option>)}
  </select>;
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
