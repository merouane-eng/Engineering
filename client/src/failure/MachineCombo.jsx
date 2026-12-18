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

const MARQUEE_GAP = 48;      // espace entre la fin du texte et sa reprise (px)
const MARQUEE_SPEED = 45;    // vitesse de défilement (px par seconde)
const MARQUEE_PAUSE = 0.1;   // part du cycle où le texte reste immobile au début

// Texte défilant (marquee) : quand le nom de la machine sélectionnée est plus large
// que la cellule, il défile de droite à gauche en boucle, sans changer d'orientation.
// Le texte reste immobile pendant la saisie et si l'utilisateur a demandé moins d'animations.
function useMarquee(text, enabled) {
  const inputRef = useRef(null);
  const viewRef = useRef(null);
  const textRef = useRef(null);
  const [state, setState] = useState({ scrolling: false, style: undefined });
  useEffect(() => {
    if (!enabled || !text) { setState({ scrolling: false, style: undefined }); return undefined; }
    const view = viewRef.current;
    const input = inputRef.current;
    if (!view || !input) return undefined;
    const reduce = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const measure = () => {
      if (!viewRef.current || !textRef.current || !inputRef.current) return;
      const css = window.getComputedStyle(inputRef.current);
      const padL = parseFloat(css.paddingLeft) + parseFloat(css.borderLeftWidth) || 0;
      const padR = parseFloat(css.paddingRight) + parseFloat(css.borderRightWidth) || 0;
      const base = { paddingLeft: `${padL}px`, paddingRight: `${padR}px`, fontSize: css.fontSize, fontWeight: css.fontWeight, fontFamily: css.fontFamily };
      const available = inputRef.current.clientWidth - (parseFloat(css.paddingLeft) || 0) - (parseFloat(css.paddingRight) || 0);
      const width = textRef.current.scrollWidth;
      const overflow = width > available + 1 && !(reduce && reduce.matches);
      if (!overflow) { setState(current => current.scrolling || !current.style ? { scrolling: false, style: base } : current); return; }
      const distance = Math.ceil(width + MARQUEE_GAP);
      const duration = Math.max(6, distance / MARQUEE_SPEED / (1 - MARQUEE_PAUSE));
      setState({ scrolling: true, style: { ...base, "--pf-mq-dist": `${distance}px`, "--pf-mq-dur": `${duration.toFixed(2)}s`, "--pf-mq-gap": `${MARQUEE_GAP}px` } });
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) { ro.observe(input); }
    window.addEventListener("resize", measure);
    reduce?.addEventListener?.("change", measure);
    document.fonts?.ready?.then(measure).catch(() => {});
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); reduce?.removeEventListener?.("change", measure); };
  }, [text, enabled]);
  return { inputRef, viewRef, textRef, scrolling: enabled && state.scrolling, style: state.style };
}

// Même défilement pour un texte de la liste des suggestions (nom de machine coupé).
export function MarqueeText({ text, className = "" }) {
  const viewRef = useRef(null);
  const textRef = useRef(null);
  const [style, setStyle] = useState(null);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !text) return undefined;
    const reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const measure = () => {
      if (!viewRef.current || !textRef.current) return;
      const width = textRef.current.scrollWidth;
      if (width <= viewRef.current.clientWidth + 1 || (reduce && reduce.matches)) { setStyle(null); return; }
      const distance = Math.ceil(width + MARQUEE_GAP);
      const duration = Math.max(6, distance / MARQUEE_SPEED / (1 - MARQUEE_PAUSE));
      setStyle(current => current && current["--pf-mq-dist"] === `${distance}px` ? current
        : { "--pf-mq-dist": `${distance}px`, "--pf-mq-dur": `${duration.toFixed(2)}s`, "--pf-mq-gap": `${MARQUEE_GAP}px` });
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(view);
    document.fonts?.ready?.then(measure).catch(() => {});
    return () => ro?.disconnect();
  }, [text]);
  return <span ref={viewRef} className={`pf-mq${style ? " is-on" : ""}${className ? ` ${className}` : ""}`} style={style || undefined} title={text}>
    <span className="pf-mqTrack"><span ref={textRef}>{text}</span>{style && <span aria-hidden="true">{text}</span>}</span>
  </span>;
}

export default function MachineCombo({ machines, unite, value, onSelect }) {
  const selected = machines.find(m => m.tag === value);
  const label = selected ? `${selected.tag} — ${selected.designation || ""}` : value || "";
  const [query, setQuery] = useState(label);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const marquee = useMarquee(label, !open);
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
  return <div className={`pf-combo${marquee.scrolling ? " is-marquee" : ""}`} ref={box}>
    <input ref={marquee.inputRef} required value={query} placeholder="Tapez le tag ou le nom de la machine..." autoComplete="off"
      onFocus={event => { setOpen(true); setActive(0); event.target.select(); }}
      onChange={event => { setQuery(event.target.value); setOpen(true); setActive(0); if (value) onSelect(null); }}
      onKeyDown={onKey} role="combobox" aria-expanded={open} aria-label="Machine"/>
    {!open && label && <div className="pf-marquee" ref={marquee.viewRef} aria-hidden="true" style={marquee.style}>
      <div className="pf-marqueeTrack">
        <span ref={marquee.textRef}>{label}</span>
        {marquee.scrolling && <span>{label}</span>}
      </div>
    </div>}
    {open && <ul className="pf-comboList" role="listbox">
      {results.map((m, index) => <li key={m.tag} role="option" aria-selected={index === active} className={index === active ? "active" : ""}
        onMouseDown={event => { event.preventDefault(); choose(m); }} onMouseEnter={() => setActive(index)}>
        <b>{m.tag}</b><MarqueeText text={m.designation || "—"}/><small>{localisationName(m.unite, { withSite: true })}</small>
      </li>)}
      {!results.length && <li className="pf-comboEmpty">Aucune machine trouvée</li>}
    </ul>}
  </div>;
}
