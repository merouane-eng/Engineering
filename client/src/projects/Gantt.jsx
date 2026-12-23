// Diagramme de Gantt interactif (fait maison, sans dépendance) : tâches, sous-tâches, dépendances, jalons,
// avancement, retards, ligne « aujourd'hui », zoom et glisser-déposer (déplacer / allonger une barre).
import React, { useMemo, useRef, useState, useEffect } from "react";
import { ZoomIn, ZoomOut, Flag, CornerDownRight, Crosshair } from "lucide-react";
import { addDays, daysBetween, parseDay, fmtDay, DONE_TASK, TASK_STATUSES, labelOf } from "./projectModel.js";
import { personLabel } from "./ui.jsx";
import { tr, uiLang, uiLocale } from "./projectI18n.js";

const ZOOMS = [["day", "Jours", 34], ["week", "Semaines", 13], ["month", "Mois", 4.2]];
const ROW = 38;

export default function Gantt({ tasks, milestones, deps, people, today, canEdit, onMove, onOpenTask, project }) {
  const [zoom, setZoom] = useState(() => localStorage.getItem("prj_gantt_zoom") || "week");
  const [preview, setPreview] = useState(null); // {id, ds, de}
  const scroller = useRef(null), lang = uiLang();
  const px = ZOOMS.find(z => z[0] === zoom)[2];
  const rows = useMemo(() => {
    const top = tasks.filter(t => !t.parent_id), kids = new Map();
    for (const t of tasks) if (t.parent_id) { const k = t.parent_id; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(t); }
    const out = [];
    for (const t of top) { out.push({ ...t, level: 0 }); for (const k of kids.get(t.id) || []) out.push({ ...k, level: 1 }); }
    for (const t of tasks) if (t.parent_id && !top.some(p => p.id === t.parent_id)) out.push({ ...t, level: 1 });
    return out;
  }, [tasks]);
  const [start, end] = useMemo(() => {
    const ds = [today, project?.debut_prevu, project?.fin_prevue, ...tasks.flatMap(t => [t.debut, t.echeance]), ...milestones.map(m => m.date_prevue)].filter(Boolean).map(d => String(d).slice(0, 10)).sort();
    const s = addDays(ds[0], zoom === "month" ? -20 : -5), e = addDays(ds[ds.length - 1], zoom === "month" ? 45 : 14);
    return [zoom === "day" ? s : addDays(s, -((parseDay(s).getUTCDay() + 6) % 7)), e];
  }, [tasks, milestones, today, zoom, project]);
  const span = daysBetween(start, end) + 1, width = span * px;
  const x = iso => daysBetween(start, String(iso).slice(0, 10)) * px;
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = Math.max(0, x(today) - el.clientWidth / 3); }, [zoom, start]);
  const setZ = z => { setZoom(z); localStorage.setItem("prj_gantt_zoom", z); };

  // Graduation : mois + jours / semaines.
  const ticks = useMemo(() => {
    const months = [], minor = [];
    for (let i = 0; i < span; i++) {
      const iso = addDays(start, i), d = parseDay(iso);
      if (i === 0 || d.getUTCDate() === 1) months.push({ iso, left: i * px, label: d.toLocaleDateString(uiLocale(), { month: zoom === "month" ? "short" : "long", year: "numeric", timeZone: "UTC" }) });
      if (zoom === "day") minor.push({ iso, left: i * px, label: d.getUTCDate(), we: [0, 6].includes(d.getUTCDay()) });
      else if (zoom === "week" && d.getUTCDay() === 1) minor.push({ iso, left: i * px, label: (lang === "en" ? "W" : "S") + isoWeek(d) });
    }
    return { months, minor };
  }, [start, span, px, zoom, lang]);

  const index = new Map(rows.map((r, i) => [r.id, i]));
  const geom = t => {
    const p = preview?.id === t.id ? preview : null;
    const s = t.debut || t.echeance, e = t.echeance || t.debut;
    if (!s) return null;
    const ss = p ? addDays(s, p.ds) : s, ee = p ? addDays(e, p.de) : e;
    return { left: x(ss), width: Math.max(px * 0.8, (daysBetween(ss, ee) + 1) * px), s: ss, e: ee };
  };

  const drag = useRef(null);
  const down = (e, t, mode) => {
    if (!canEdit || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { t, mode, x0: e.clientX, moved: false };
  };
  const move = e => {
    const d = drag.current; if (!d) return;
    const delta = Math.round((e.clientX - d.x0) / px);
    if (delta !== 0) d.moved = true;
    const ds = d.mode === "move" ? delta : 0, de = delta;
    const s = d.t.debut || d.t.echeance, en = d.t.echeance || d.t.debut;
    if (d.mode === "end" && daysBetween(s, addDays(en, de)) < 0) return;
    setPreview({ id: d.t.id, ds, de });
  };
  const up = async () => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (!d.moved) { setPreview(null); onOpenTask?.(d.t); return; }
    const p = preview; setPreview(null);
    if (!p || (!p.ds && !p.de)) return;
    const body = {};
    if (d.t.debut) body.debut = addDays(d.t.debut, p.ds);
    if (d.t.echeance) body.echeance = addDays(d.t.echeance, p.de);
    if (!d.t.debut && d.mode === "end") body.debut = d.t.echeance;
    await onMove(d.t, body);
  };

  const links = deps.map(l => {
    const a = rows.find(r => r.id === l.depend_de_id), b = rows.find(r => r.id === l.tache_id);
    if (!a || !b) return null; const ga = geom(a), gb = geom(b); if (!ga || !gb) return null;
    const y1 = index.get(a.id) * ROW + ROW / 2, y2 = index.get(b.id) * ROW + ROW / 2;
    const x1 = l.type_lien === "SS" || l.type_lien === "SF" ? ga.left : ga.left + ga.width, x2 = l.type_lien === "FF" || l.type_lien === "SF" ? gb.left + gb.width : gb.left;
    const late = ga.e && gb.s && l.type_lien === "FS" && gb.s <= ga.e;
    const mid = Math.max(x1 + 8, Math.min(x2 - 8, x1 + 12));
    return <path key={l.tache_id + "-" + l.depend_de_id} className={late ? "late" : ""} d={`M${x1},${y1} H${mid} V${y2} H${x2 - 4}`} markerEnd="url(#prj-arrow)" />;
  }).filter(Boolean);

  const height = Math.max(rows.length, 1) * ROW;
  return <div className="prj-gantt">
    <div className="prj-ganttBar">
      <div className="prj-seg">{ZOOMS.map(([k, l]) => <button key={k} type="button" className={zoom === k ? "active" : ""} onClick={() => setZ(k)}>{k === "month" && lang === "en" ? "Months" : l}</button>)}</div>
      <button type="button" className="prj-btn icon" onClick={() => setZ(ZOOMS[Math.max(0, ZOOMS.findIndex(z => z[0] === zoom) - 1)][0])} aria-label="Zoom avant"><ZoomIn /></button>
      <button type="button" className="prj-btn icon" onClick={() => setZ(ZOOMS[Math.min(2, ZOOMS.findIndex(z => z[0] === zoom) + 1)][0])} aria-label="Zoom arrière"><ZoomOut /></button>
      <button type="button" className="prj-btn" onClick={() => { const el = scroller.current; if (el) el.scrollTo({ left: Math.max(0, x(today) - el.clientWidth / 3), behavior: "smooth" }); }}><Crosshair /> Aujourd'hui</button>
      <span className="prj-legend"><i className="bar" />Tâche <i className="prog" />Avancement <i className="late" />En retard <i className="ms" />Jalon {canEdit && <em>· Glissez une barre pour la déplacer, sa poignée droite pour changer l'échéance.</em>}</span>
    </div>
    <div className="prj-ganttBody">
      <div className="prj-ganttLeft">
        <div className="head">Tâche</div>
        <div className="msRow">Jalons</div>
        {rows.map(t => <button type="button" key={t.id} className={"row l" + t.level} onClick={() => onOpenTask?.(t)} title={t.titre}>
          {t.level ? <CornerDownRight className="sub" /> : null}<span className="ref">{t.reference}</span><span className="name" data-i18n-skip="">{t.titre}</span><small>{personLabel(people, t.responsable_id)}</small></button>)}
        {!rows.length && <p className="prj-muted pad">Aucune tâche.</p>}
      </div>
      <div className="prj-ganttRight" ref={scroller} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setPreview(null); }}>
        <div style={{ width, position: "relative" }}>
          <div className="scale">
            <div className="months">{ticks.months.map(m => <span key={m.iso} style={{ left: m.left }}>{m.label}</span>)}</div>
            <div className="minor">{ticks.minor.map(m => <span key={m.iso} className={m.we ? "we" : ""} style={{ left: m.left, width: zoom === "day" ? px : px * 7 }}>{m.label}</span>)}</div>
          </div>
          <div className="msRow">{milestones.map(m => <span key={m.id} className={"ms " + m.statut + (!["atteint", "annule"].includes(m.statut) && m.date_prevue < today ? " late" : "")} style={{ left: x(m.date_prevue) + px / 2 }} title={m.nom + " · " + fmtDay(m.date_prevue)}><Flag /><em data-i18n-skip="">{m.nom}</em></span>)}</div>
          <div className="grid" style={{ height }}>
            {zoom !== "month" && ticks.minor.map(m => <i key={m.iso} className={m.we ? "we" : ""} style={{ left: m.left, width: zoom === "day" ? px : 1 }} />)}
            {zoom === "month" && ticks.months.map(m => <i key={m.iso} style={{ left: m.left, width: 1 }} />)}
            {milestones.map(m => <b key={"l" + m.id} className="msLine" style={{ left: x(m.date_prevue) + px / 2 }} />)}
            <b className="todayLine" style={{ left: x(today) + px / 2 }} title={"Aujourd'hui · " + fmtDay(today)} />
            <svg className="links" width={width} height={height}><defs><marker id="prj-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker></defs>{links}</svg>
            {rows.map((t, i) => { const g = geom(t);
              const late = !DONE_TASK.has(t.statut) && t.echeance && t.echeance < today;
              return <div key={t.id} className="lane" style={{ top: i * ROW }}>
                {g ? <div className={"bar " + t.statut + (late ? " late" : "") + (t.level ? " sub" : "") + (preview?.id === t.id ? " dragging" : "") + (canEdit ? " editable" : "")} style={{ left: g.left, width: g.width }}
                  onPointerDown={e => down(e, t, "move")} title={t.reference + " · " + t.titre + "\n" + fmtDay(g.s) + " → " + fmtDay(g.e) + "\n" + tr(labelOf(TASK_STATUSES, t.statut)) + " · " + Math.round(t.avancement) + " %"}>
                  <i style={{ width: Math.min(100, Number(t.avancement) || 0) + "%" }} /><span>{Math.round(t.avancement)}%</span>
                  {canEdit && <em className="handle" onPointerDown={e => down(e, t, "end")} aria-hidden="true" />}
                  {preview?.id === t.id && <small className="tip">{fmtDay(g.s)} → {fmtDay(g.e)}</small>}
                </div> : <span className="noDate">Non planifiée</span>}
              </div>; })}
          </div>
        </div>
      </div>
    </div>
  </div>;
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y) / 86400000 + 1) / 7);
}
