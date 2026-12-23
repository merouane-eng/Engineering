// Feuille de route (vue principale du calendrier) : groupes colorés, barres avec avancement, jalons et réunions,
// ligne « Aujourd'hui », déplacement à la souris et fiche rapide.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ExternalLink, CheckCircle2, Flag, Users, AlertTriangle, CalendarDays, ListChecks } from "lucide-react";
import { TASK_STATUSES, PRIORITIES, MILESTONE_STATUSES, labelOf, fmtDay, addDays, isoDay, parseDay, daysBetween } from "./projectModel.js";
import { Badge, Progress, Select, Avatar, Empty, personLabel } from "./ui.jsx";
import { tr, uiLang, uiLocale } from "./projectI18n.js";

export const SCALES = [["weeks", "Semaines"], ["months", "Mois"], ["quarters", "Trimestres"]];
const MIN_WIDTH = { weeks: 860, months: 860, quarters: 980 };
const COLORS = ["var(--apx-chart-5)", "var(--apx-chart-4)", "var(--apx-chart-3)", "var(--apx-chart-2)", "var(--apx-chart-1)", "var(--apx-chart-6)"];
const STATUS_COLOR = { a_faire: COLORS[5], planifiee: COLORS[0], en_cours: COLORS[4], en_attente: COLORS[2], bloquee: COLORS[3], en_revue: COLORS[0], terminee: COLORS[1], annulee: COLORS[5] };
export const projectColor = id => COLORS[Math.abs(Number(id) || 0) % 5];
const addMonths = (iso, n) => { const d = parseDay(iso); return isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))); };

// Période affichée : 8 semaines, 6 mois ou 4 trimestres, avec un peu de passé à gauche.
export function roadRange(scale, cursor) {
  if (scale === "weeks") { const s = addDays(cursor, -((parseDay(cursor).getUTCDay() + 6) % 7) - 7); return [s, addDays(s, 55)]; }
  if (scale === "months") { const s = addMonths(cursor, -1); return [s, addDays(addMonths(s, 6), -1)]; }
  const q = parseDay(cursor).getUTCMonth() % 3, s = addMonths(cursor, -q - 3);
  return [s, addDays(addMonths(s, 12), -1)];
}
export const roadShift = (scale, cursor, dir) => scale === "weeks" ? addDays(cursor, 28 * dir) : addMonths(cursor, (scale === "months" ? 3 : 6) * dir);

// Répartit les éléments d'un groupe sur le moins de lignes possible, sans chevauchement (libellé compris).
export function packLanes(items) {
  const ends = [];
  const start = it => it.left - (it.before || 0);
  return items.slice().sort((a, b) => start(a) - start(b) || b.width - a.width).map(it => {
    let lane = ends.findIndex(e => e + 8 <= start(it));
    if (lane < 0) lane = ends.length;
    ends[lane] = Math.max(it.left + it.width, it.left + (it.space || 0));
    return { ...it, lane };
  });
}

export default function Roadmap({ events, from, to, scale, today, people, projectId, canEdit, onMove, onOpenProject, onOpenTask, onCreate }) {
  const lang = uiLang();
  const [by, setBy] = useState(null), [only, setOnly] = useState(null), [open, setOpen] = useState(null), [preview, setPreview] = useState(null);
  const scroller = useRef(null), drag = useRef(null), dragged = useRef(false);
  const [avail, setAvail] = useState(900);
  useLayoutEffect(() => {
    const el = scroller.current; if (!el) return;
    const measure = () => setAvail(el.clientWidth);
    measure(); const o = new ResizeObserver(measure); o.observe(el); return () => o.disconnect();
  }, []);
  const span = daysBetween(from, to) + 1, width = Math.max(MIN_WIDTH[scale], avail), px = width / span;
  const x = iso => daysBetween(from, iso) * px;
  const todayIn = today >= from && today <= to;
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = todayIn ? Math.max(0, x(today) - el.clientWidth / 3) : 0; }, [from, scale, avail]);
  useEffect(() => { if (!open) return; const k = e => e.key === "Escape" && setOpen(null); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open]);

  const visible = events.filter(e => e.end >= from && e.start <= to);
  const tasks = visible.filter(e => e.kind === "task"), points = visible.filter(e => e.kind !== "task");
  const options = [...(projectId ? [] : [["projet", "Projet"]]), ["service", "Département"], ["responsable", "Responsable"], ["statut", "Statut"]];
  const mode = by || (!projectId ? "projet" : tasks.some(t => t.raw.service) ? "service" : "responsable");

  const groups = useMemo(() => {
    const map = new Map();
    for (const e of tasks) {
      const t = e.raw;
      const [key, label, color] = mode === "projet" ? ["p" + t.projet_id, t.prj_projets?.titre || t.prj_projets?.reference || "—", projectColor(t.projet_id)]
        : mode === "statut" ? ["s" + t.statut, tr(labelOf(TASK_STATUSES, t.statut)), STATUS_COLOR[t.statut]]
          : mode === "responsable" ? ["r" + (t.responsable_id || ""), t.responsable_id ? personLabel(people, t.responsable_id) : tr("Non affecté"), null]
            : ["d" + (t.service || ""), t.service || tr("Sans département"), null];
      if (!map.has(key)) map.set(key, { key, label, color, items: [] });
      map.get(key).items.push(e);
    }
    const list = [...map.values()];
    if (mode === "statut") list.sort((a, b) => TASK_STATUSES.findIndex(s => "s" + s[0] === a.key) - TASK_STATUSES.findIndex(s => "s" + s[0] === b.key));
    return list.map((g, i) => ({ ...g, color: g.color || COLORS[i % 5] }));
  }, [events, mode, from, to, people, lang]);
  const shown = only && groups.some(g => g.key === only) ? groups.filter(g => g.key === only) : groups;

  const ticks = useMemo(() => {
    const out = [];
    if (scale === "weeks") for (let i = 0; i < span; i += 7) { const iso = addDays(from, i); out.push({ iso, left: i * px, label: parseDay(iso).toLocaleDateString(uiLocale(), { day: "numeric", month: "short", timeZone: "UTC" }) }); }
    else for (let iso = from; iso <= to; iso = addMonths(iso, 1)) {
      const d = parseDay(iso), m = d.getUTCMonth(), y = d.getUTCFullYear();
      if (scale === "months") out.push({ iso, left: x(iso), label: d.toLocaleDateString(uiLocale(), { month: "short", timeZone: "UTC" }) + (m === 0 || iso === from ? " " + y : "") });
      else out.push({ iso, left: x(iso), minor: m % 3 !== 0, label: m % 3 === 0 ? (lang === "en" ? "Q" : "T") + (m / 3 + 1) + " " + y : "" });
    }
    return out;
  }, [from, to, scale, px, lang]);

  const place = e => {
    const p = preview?.id === e.id ? preview : null;
    const s = p ? addDays(e.start, p.ds) : e.start, f = p ? addDays(e.end, p.de) : e.end;
    const a = s < from ? from : s, b = f > to ? to : f;
    const left = x(a), w = Math.max(26, (daysBetween(a, b) + 1) * px - 3), title = e.raw.titre || "", outside = w < 110;
    const label = Math.min(170, title.length * 6.6 + 20), flip = outside && left + w + label > width;
    return { e, s, f, left: Math.min(left, width - 26), width: w, outside, flip, cutL: s < from, cutR: f > to, space: outside && !flip ? w + label : 0, before: flip ? label : 0 };
  };
  const down = (ev, e, edge) => {
    dragged.current = false;
    if (!canEdit || ev.pointerType !== "mouse" || ev.button !== 0) return;
    ev.stopPropagation(); ev.currentTarget.setPointerCapture?.(ev.pointerId);
    drag.current = { e, edge, x0: ev.clientX, ds: 0, de: 0 };
  };
  const move = ev => {
    const d = drag.current; if (!d) return;
    const delta = Math.round((ev.clientX - d.x0) / px);
    if (d.edge && daysBetween(d.e.start, d.e.end) + delta < 0) return;
    if (delta === d.de) return;
    d.ds = d.edge ? 0 : delta; d.de = delta; dragged.current = true;
    setPreview({ id: d.e.id, ds: d.ds, de: d.de });
  };
  const up = async () => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.ds || d.de) {
      const t = d.e.raw, body = {};
      if (t.debut) body.debut = addDays(t.debut, d.ds);
      if (t.echeance) body.echeance = addDays(t.echeance, d.de);
      if (d.edge && !t.debut) body.debut = d.e.start;
      if (d.edge && !t.echeance) body.echeance = addDays(d.e.end, d.de);
      await onMove(t, body);
    }
    setPreview(null);
  };
  const cancel = () => { drag.current = null; setPreview(null); };
  const click = e => { if (dragged.current) { dragged.current = false; return; } setOpen(e); };

  const bar = p => {
    const t = p.e.raw, done = t.statut === "terminee", soft = !done && !["en_cours", "en_revue"].includes(t.statut), value = done ? 100 : Math.round(Number(t.avancement) || 0);
    return <button type="button" key={p.e.id} className={"prj-rbar" + (soft ? " soft" : "") + (t.statut === "annulee" ? " off" : "") + (p.e.late ? " late" : "") + (p.outside ? " out" : "") + (p.flip ? " flip" : "") + (p.cutL ? " cutL" : "") + (p.cutR ? " cutR" : "") + (canEdit ? " editable" : "") + (preview?.id === p.e.id ? " dragging" : "") + (open?.id === p.e.id ? " open" : "")}
      style={{ left: p.left, width: p.width, top: p.lane * 46 }} data-i18n-skip="" aria-label={p.e.title + " · " + tr(labelOf(TASK_STATUSES, t.statut)) + " · " + value + " %"}
      title={p.e.title + "\n" + fmtDay(p.s) + " → " + fmtDay(p.f) + "\n" + tr(labelOf(TASK_STATUSES, t.statut)) + " · " + value + " %"}
      onPointerDown={ev => down(ev, p.e, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onClick={() => click(p.e)}>
      <span className="top"><strong>{t.titre}</strong>{!p.outside && <em>{p.e.late ? tr("En retard") : done ? "✓" : value + " %"}</em>}</span>
      <span className="track"><i style={{ width: value + "%" }} /></span>
      {canEdit && !p.cutR && <b className="grip" onPointerDown={ev => down(ev, p.e, true)} aria-hidden="true" />}
      {preview?.id === p.e.id && <small className="tip">{fmtDay(p.s)} → {fmtDay(p.f)}</small>}
    </button>;
  };
  const doneCount = tasks.filter(e => e.raw.statut === "terminee").length, lateCount = tasks.filter(e => e.late).length;
  const next = points.filter(e => e.kind === "milestone" && !["atteint", "annule"].includes(e.raw.statut) && e.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const nextIn = next ? daysBetween(today, next.start) : null;
  const pins = packLanes(points.map(e => { const left = x(e.start) + px / 2 - 8, name = e.raw.nom || e.raw.titre || "", w = Math.min(190, Math.max(74, name.length * 6.4 + 22)) + 24; return { e, name, left: Math.max(0, Math.min(left, width - w)), width: w }; }));

  return <div className="prj-road">
    <div className="prj-roadStats">
      <span className="ok"><CheckCircle2 />{tr(doneCount + (doneCount > 1 ? " tâches terminées" : " tâche terminée"))}</span>
      {lateCount > 0 && <span className="bad"><AlertTriangle />{tr(lateCount + " en retard")}</span>}
      {next && <button type="button" className="ms" onClick={() => setOpen(next)}><Flag />{tr(nextIn ? "Prochain jalon dans " + nextIn + (nextIn > 1 ? " jours" : " jour") : "Jalon aujourd'hui")}</button>}
    </div>
    <div className="prj-roadGrid">
      <aside className="prj-roadSide">
        <label><small>Grouper par</small><Select list={options} value={mode} onChange={v => { setBy(v); setOnly(null); }} /></label>
        <div className="list">
          <button type="button" className={only ? "" : "active"} onClick={() => setOnly(null)}><span className="nm">Tout afficher</span><em>{tasks.length}</em></button>
          {groups.map(g => <button type="button" key={g.key} className={only === g.key ? "active" : ""} style={{ "--c": g.color }} aria-pressed={only === g.key} onClick={() => setOnly(only === g.key ? null : g.key)} title={g.label}>
            <i /><span className="nm">{g.label}</span><em>{g.items.length}</em></button>)}
        </div>
      </aside>
      <div className="prj-roadScroll" ref={scroller}>
        <div className="prj-roadCanvas" style={{ width }}>
          <div className="scale">{ticks.map(t => <span key={t.iso} style={{ left: t.left }}>{t.label}</span>)}</div>
          <div className="lines" aria-hidden="true">{ticks.map(t => <i key={t.iso} className={t.minor ? "minor" : ""} style={{ left: t.left }} />)}</div>
          {todayIn && <div className="now" style={{ left: x(today) + px / 2 }}><span>Aujourd'hui</span></div>}
          {!visible.length && <Empty icon={CalendarDays} title="Rien de prévu sur cette période" action={onCreate && <button type="button" className="prj-btn go" onClick={onCreate}>Créer une tâche</button>}>Changez de période avec les flèches ou ajoutez une tâche datée.</Empty>}
          {shown.map(g => { const lanes = packLanes(g.items.map(place)), n = Math.max(...lanes.map(l => l.lane)) + 1;
            return <section key={g.key} className="group" style={{ "--c": g.color }}><h4><i /><span>{g.label}</span></h4><div className="lanes" style={{ height: n * 46 - 6 }}>{lanes.map(bar)}</div></section>; })}
          {pins.length > 0 && <section className="group pins" style={{ "--c": "var(--apx-primary)" }}><h4><i /><span>Jalons et réunions</span></h4>
            <div className="lanes" style={{ height: (Math.max(...pins.map(p => p.lane)) + 1) * 46 - 6 }}>{pins.map(p => <button type="button" key={p.e.id} data-i18n-skip="" title={p.name + " · " + fmtDay(p.e.start)}
              className={"prj-rpin " + p.e.kind + (p.e.late ? " late" : "") + (p.e.raw.statut === "atteint" ? " done" : "") + (open?.id === p.e.id ? " open" : "")} style={{ left: p.left, width: p.width, top: p.lane * 46, "--c": p.e.kind === "meeting" ? "var(--apx-violet)" : projectId ? "var(--apx-primary)" : projectColor(p.e.raw.projet_id) }} onClick={() => setOpen(p.e)}>
              <i className="mark" /><span><strong>{p.name}</strong><small>{parseDay(p.e.start).toLocaleDateString(uiLocale(), { day: "numeric", month: "short", timeZone: "UTC" })}</small></span></button>)}</div></section>}
        </div>
      </div>
    </div>
    {open && <QuickCard ev={events.find(e => e.id === open.id) || open} people={people} onClose={() => setOpen(null)} onOpenProject={onOpenProject} onOpenTask={onOpenTask} />}
  </div>;
}

function QuickCard({ ev, people, onClose, onOpenProject, onOpenTask }) {
  const r = ev.raw, p = r.prj_projets, task = ev.kind === "task", Icon = task ? ListChecks : ev.kind === "milestone" ? Flag : Users;
  const color = ev.kind === "meeting" ? "var(--apx-violet)" : projectColor(r.projet_id);
  // Hors de la carte du calendrier (animée, donc piège pour position:fixed) mais dans #root pour garder la traduction.
  return createPortal(<div className="prj prj-roadFloat"><aside className="prj-roadCard" role="dialog" aria-label={r.titre || r.nom} style={{ "--c": color }}>
    <header><span className="ico"><Icon /></span><div className="prj-tags">{task && <span className="prj-ref">{r.reference}</span>}
      {task ? <Badge list={TASK_STATUSES} value={r.statut} /> : ev.kind === "milestone" ? <Badge list={MILESTONE_STATUSES} value={r.statut} /> : <Badge tone="violet">Réunion</Badge>}
      {ev.late && <Badge tone="bad">En retard</Badge>}{ev.important && <Badge tone="warn">Importante</Badge>}{task && <Badge list={PRIORITIES} value={r.priorite} />}</div>
      <button type="button" className="prj-modalClose" onClick={onClose} aria-label="Fermer"><X /></button></header>
    <h4 data-i18n-skip="">{r.titre || r.nom}</h4>
    {p && <p data-i18n-skip="">{p.reference} · {p.titre}</p>}
    <div className="meta"><span><CalendarDays />{ev.kind === "meeting" ? new Date(r.debut).toLocaleString(uiLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" }) : ev.start === ev.end ? fmtDay(ev.start) : fmtDay(ev.start) + " → " + fmtDay(ev.end)}</span>
      {ev.kind !== "meeting" ? <span><Avatar name={personLabel(people, r.responsable_id)} size={20} />{r.responsable_id ? personLabel(people, r.responsable_id) : "Non affecté"}</span>
        : (r.participants || []).length > 0 && <span className="prj-avatars">{r.participants.slice(0, 6).map(id => <Avatar key={id} name={personLabel(people, id)} size={22} />)}</span>}</div>
    {task && <><Progress value={r.statut === "terminee" ? 100 : r.avancement} /><strong className="pct">{tr((r.statut === "terminee" ? 100 : Math.round(r.avancement)) + " % réalisé")}</strong></>}
    {(onOpenProject || task && onOpenTask) && <footer>{task && onOpenTask && <button type="button" className="prj-btn go" onClick={() => { onClose(); onOpenTask(r); }}><ExternalLink /> Ouvrir la tâche</button>}
      {onOpenProject && <button type="button" className="prj-btn go" onClick={() => onOpenProject(r.projet_id)}><ExternalLink /> Ouvrir le projet</button>}</footer>}
  </aside></div>, document.getElementById("root") || document.body);
}
