// Calendrier des projets (global ou d'un projet) : feuille de route, jour, semaine, mois, année.
// Une requête par période affichée, gardée en mémoire tant que le calendrier est ouvert (pas de doublon).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Plus, Flag, Users, AlertTriangle, ListChecks, ExternalLink, SlidersHorizontal } from "lucide-react";
import { TASK_STATUSES, PRIORITIES, MILESTONE_STATUSES, labelOf, fmtDay, addDays, isoDay, parseDay, daysBetween, DONE_TASK } from "./projectModel.js";
import { Badge, Modal, Select, usePeople, personLabel, J } from "./ui.jsx";
import { uiLang, uiLocale } from "./projectI18n.js";
import TaskForm from "./TaskForm.jsx";
import Roadmap, { SCALES, roadRange, roadShift, projectColor } from "./Roadmap.jsx";

const VIEWS = [["roadmap", "Feuille de route"], ["day", "Jour"], ["week", "Semaine"], ["month", "Mois"], ["year", "Année"]];
const WEEKDAYS = { fr: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"], en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] };
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
const mondayOf = iso => { const d = parseDay(iso); const wd = (d.getUTCDay() + 6) % 7; return addDays(iso, -wd); };
const monthStart = iso => iso.slice(0, 7) + "-01";
const monthLabel = iso => parseDay(iso).toLocaleDateString(uiLocale(), { month: "long", year: "numeric", timeZone: "UTC" });

function rangeOf(view, cursor, scale) {
  if (view === "roadmap") return roadRange(scale, cursor);
  if (view === "day") return [cursor, cursor];
  if (view === "week") { const s = mondayOf(cursor); return [s, addDays(s, 6)]; }
  if (view === "month") { const s = mondayOf(monthStart(cursor)); return [s, addDays(s, 41)]; }
  return [cursor.slice(0, 4) + "-01-01", cursor.slice(0, 4) + "-12-31"];
}
function shift(view, cursor, dir, scale) {
  if (view === "roadmap") return roadShift(scale, cursor, dir);
  if (view === "day") return addDays(cursor, dir);
  if (view === "week") return addDays(cursor, 7 * dir);
  const d = parseDay(cursor);
  if (view === "month") return isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + dir, 1)));
  return (d.getUTCFullYear() + dir) + "-01-01";
}

export default function ProjectCalendar({ api, ctx, projectId, onOpenProject, onOpenTask, onChanged, canEdit = ctx.rights.edit, canCreate = ctx.rights.create }) {
  const [view, setView] = useState(() => { const v = localStorage.getItem("prj_cal_view2"); return VIEWS.some(x => x[0] === v) ? v : "roadmap"; });
  const [scale, setScale] = useState(() => { const v = localStorage.getItem("prj_road_scale"); return SCALES.some(x => x[0] === v) ? v : "months"; });
  const [showFilters, setShowFilters] = useState(false);
  const [cursor, setCursor] = useState(todayIso());
  const [data, setData] = useState(null), [error, setError] = useState("");
  const [filters, setFilters] = useState({ projet: "", personne: "", service: "", unite: "", priorite: "", statut: "" });
  const [detail, setDetail] = useState(null), [creating, setCreating] = useState(null), [projects, setProjects] = useState(null);
  const cache = useRef(new Map());
  const people = usePeople(ctx), lang = uiLang(), WD = WEEKDAYS[lang];
  const [from, to] = rangeOf(view, cursor, scale);
  const key = from + ":" + to;
  const load = (force) => {
    if (!force && cache.current.has(key)) { setData(cache.current.get(key)); return; }
    api("/api/projets/calendrier?from=" + from + "&to=" + to + (projectId ? "&projet=" + projectId : "")).then(d => { cache.current.set(key, d); setData(d); setError(""); }).catch(e => setError(e.message));
  };
  useEffect(() => load(false), [key]);
  const reload = () => { cache.current.clear(); load(true); onChanged?.(); };
  const setV = v => { setView(v); localStorage.setItem("prj_cal_view2", v); };
  const setS = v => { setScale(v); localStorage.setItem("prj_road_scale", v); };
  const today = todayIso(), activeFilters = Object.values(filters).filter(Boolean).length;

  const events = useMemo(() => {
    if (!data) return [];
    const f = filters, out = [];
    const pass = (pid, service, unite) => (!f.projet || String(pid) === f.projet) && (!f.service || service === f.service) && (!f.unite || unite === f.unite);
    for (const t of data.taches) {
      if (!pass(t.projet_id, t.service || t.prj_projets?.service, t.prj_projets?.unite)) continue;
      if (f.personne && t.responsable_id !== f.personne) continue;
      if (f.priorite && t.priorite !== f.priorite) continue;
      if (f.statut && t.statut !== f.statut) continue;
      const s = t.debut || t.echeance, e = t.echeance || t.debut;
      out.push({ kind: "task", id: "t" + t.id, start: s, end: e, title: t.reference + " · " + t.titre, raw: t, late: !DONE_TASK.has(t.statut) && t.echeance && t.echeance < today, tone: t.statut });
    }
    // Les filtres priorité / statut portent sur les tâches : jalons et réunions sont alors masqués.
    for (const j of data.jalons) {
      if (!pass(j.projet_id, j.prj_projets?.service, j.prj_projets?.unite) || (f.personne && j.responsable_id !== f.personne) || f.priorite || f.statut) continue;
      out.push({ kind: "milestone", id: "j" + j.id, start: j.date_prevue, end: j.date_prevue, title: "◆ " + j.nom, raw: j, late: !["atteint", "annule"].includes(j.statut) && j.date_prevue < today });
    }
    for (const r of data.reunions) {
      if (!pass(r.projet_id, r.prj_projets?.service, r.prj_projets?.unite) || (f.personne && !(r.participants || []).includes(f.personne)) || f.priorite || f.statut) continue;
      const day = new Date(r.debut).toLocaleDateString("en-CA", { timeZone: "Africa/Algiers" });
      out.push({ kind: "meeting", id: "r" + r.id, start: day, end: day, title: new Date(r.debut).toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Algiers" }) + " " + r.titre, raw: r, important: r.importante });
    }
    return out;
  }, [data, filters, today, lang]);
  const onDay = iso => events.filter(e => e.start <= iso && e.end >= iso);
  const projectList = useMemo(() => { const m = new Map(); for (const t of [...(data?.taches || []), ...(data?.jalons || []), ...(data?.reunions || [])]) if (t.prj_projets) m.set(String(t.projet_id), t.prj_projets.reference + " · " + t.prj_projets.titre); return [...m.entries()]; }, [data]);
  const services = useMemo(() => [...new Set(ctx.people.map(p => p.service).filter(Boolean))].sort().map(s => [s, s]), [ctx]);

  // Glisser-déposer : une tâche déplacée garde sa durée.
  const drag = useRef(null);
  const onDragStart = (e, ev) => { if (!canEdit || ev.kind !== "task") return e.preventDefault(); drag.current = ev; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ev.id); };
  const onDrop = async (e, iso) => {
    e.preventDefault(); const ev = drag.current; drag.current = null; if (!ev) return;
    const anchor = ev.raw.echeance || ev.raw.debut, delta = daysBetween(anchor, iso); if (!delta) return;
    const body = {}; if (ev.raw.debut) body.debut = addDays(ev.raw.debut, delta); if (ev.raw.echeance) body.echeance = addDays(ev.raw.echeance, delta);
    try { await api("/api/projets/taches/" + ev.raw.id, { method: "PATCH", body: J(body) }); reload(); } catch (err) { setError(err.message); }
  };
  const moveTask = async (t, body) => { try { await api("/api/projets/taches/" + t.id, { method: "PATCH", body: J(body) }); reload(); } catch (err) { setError(err.message); } };
  const startCreate = iso => {
    if (!canCreate) return;
    if (!projectId && !projects) api("/api/projets?limit=100&tri=reference").then(d => setProjects(d.items.filter(p => !["termine", "annule"].includes(p.statut)))).catch(() => setProjects([]));
    setCreating({ debut: iso, echeance: iso });
  };
  const chip = ev => <button type="button" key={ev.id} draggable={canEdit && ev.kind === "task"} onDragStart={e => onDragStart(e, ev)} onClick={e => { e.stopPropagation(); setDetail(ev); }}
    className={"prj-ev " + ev.kind + " " + (ev.tone || "") + (ev.late ? " late" : "") + (ev.important ? " important" : "") + (ev.raw.priorite === "critique" ? " critical" : "")} title={ev.title} style={!projectId && ev.kind === "task" ? { "--ev": projectColor(ev.raw.projet_id) } : undefined}>
    {ev.kind === "meeting" ? <Users /> : ev.kind === "milestone" ? <Flag /> : null}<span data-i18n-skip="">{ev.title}</span></button>;
  const dayCell = (iso, { muted, max = 3 } = {}) => {
    const list = onDay(iso);
    return <div key={iso} className={"prj-day" + (muted ? " muted" : "") + (iso === today ? " today" : "") + ([5, 6].includes((parseDay(iso).getUTCDay() + 6) % 7) ? " we" : "")}
      onDragOver={e => canEdit && e.preventDefault()} onDrop={e => onDrop(e, iso)} onDoubleClick={() => startCreate(iso)}>
      <div className="d"><button type="button" onClick={() => { setCursor(iso); setV("day"); }} aria-label={"Voir le " + fmtDay(iso)}>{Number(iso.slice(8))}</button>
        {canCreate && <button type="button" className="add" onClick={() => startCreate(iso)} aria-label="Créer une tâche ce jour"><Plus /></button>}</div>
      {list.slice(0, max).map(chip)}{list.length > max && <button type="button" className="prj-more" onClick={() => { setCursor(iso); setV("day"); }}>+{list.length - max} autres</button>}
    </div>;
  };
  const short = iso => parseDay(iso).toLocaleDateString(uiLocale(), { month: "short", year: "numeric", timeZone: "UTC" });
  const title = view === "roadmap" ? (scale === "weeks" ? fmtDay(from) + " – " + fmtDay(to) : short(from) + " – " + short(to)) : view === "day" ? parseDay(cursor).toLocaleDateString(uiLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : view === "week" ? "Semaine du " + fmtDay(from) : view === "month" ? monthLabel(cursor) : cursor.slice(0, 4);

  return <section className="prj-card prj-cal">
    <div className="prj-calHead">
      <div className="nav"><button type="button" className="prj-btn icon" onClick={() => setCursor(shift(view, cursor, -1, scale))} aria-label="Période précédente"><ChevronLeft /></button>
        <button type="button" className="prj-btn" onClick={() => setCursor(today)}>Aujourd'hui</button>
        <button type="button" className="prj-btn icon" onClick={() => setCursor(shift(view, cursor, 1, scale))} aria-label="Période suivante"><ChevronRight /></button>
        <h3><CalendarDays /> <span className="cap">{title}</span></h3></div>
      <div className="prj-seg">{VIEWS.map(([k, l]) => <button key={k} type="button" className={view === k ? "active" : ""} onClick={() => setV(k)}>{l}</button>)}</div>
    </div>
    <div className="prj-calTools">
      {view === "roadmap" && <div className="prj-seg" role="group" aria-label="Échelle">{SCALES.map(([k, l]) => <button key={k} type="button" className={scale === k ? "active" : ""} onClick={() => setS(k)}>{k === "months" && lang === "en" ? "Months" : l}</button>)}</div>}
      <button type="button" className={"prj-btn" + (showFilters || activeFilters ? " on" : "")} aria-expanded={showFilters} onClick={() => setShowFilters(s => !s)}><SlidersHorizontal /> Filtres{activeFilters > 0 && <em className="prj-count">{activeFilters}</em>}</button>
      {activeFilters > 0 && <button type="button" className="prj-link" onClick={() => setFilters({ projet: "", personne: "", service: "", unite: "", priorite: "", statut: "" })}>Effacer les filtres</button>}
      <span className="prj-spacer" />
      {canCreate && <button type="button" className="prj-btn go" onClick={() => startCreate(view === "day" ? cursor : today)}><Plus /> Nouvelle tâche</button>}
    </div>
    {showFilters && <div className="prj-toolbar compact">
      {!projectId && <Select list={projectList} value={filters.projet} onChange={x => setFilters({ ...filters, projet: x || "" })} empty="Tous les projets" />}
      <Select list={ctx.people.map(p => [p.id, p.nom])} value={filters.personne} onChange={x => setFilters({ ...filters, personne: x || "" })} empty="Toutes les personnes" />
      <Select list={services} value={filters.service} onChange={x => setFilters({ ...filters, service: x || "" })} empty="Tous départements" />
      {!projectId && <Select list={ctx.localisations} value={filters.unite} onChange={x => setFilters({ ...filters, unite: x || "" })} empty="Toutes unités" />}
      <Select list={PRIORITIES} value={filters.priorite} onChange={x => setFilters({ ...filters, priorite: x || "" })} empty="Toutes priorités" />
      <Select list={TASK_STATUSES} value={filters.statut} onChange={x => setFilters({ ...filters, statut: x || "" })} empty="Tous statuts" />
    </div>}
    {view !== "roadmap" && <div>
      <span className="prj-legend"><i className="task" />Tâche <i className="milestone" />Jalon <i className="meeting" />Réunion <i className="late" />En retard</span>
    </div>}
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {!data ? <div className="prj-skel tall" /> : view === "roadmap" ? <Roadmap events={events} from={from} to={to} scale={scale} today={today} people={people} projectId={projectId} canEdit={canEdit}
      onMove={moveTask} onOpenProject={onOpenProject} onOpenTask={onOpenTask} onCreate={canCreate ? () => startCreate(today) : null} /> : view === "month" ? <div className="prj-month" role="grid">
      {WD.map(d => <div key={d} className="wd">{d}</div>)}
      {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map(iso => dayCell(iso, { muted: iso.slice(0, 7) !== cursor.slice(0, 7) }))}
    </div> : view === "week" ? <div className="prj-week">
      {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((iso, i) => <div key={iso} className="col"><div className="wd">{WD[i]} {fmtDay(iso).slice(0, 6)}</div>{dayCell(iso, { max: 30 })}</div>)}
    </div> : view === "day" ? <div className="prj-dayView" onDragOver={e => canEdit && e.preventDefault()} onDrop={e => onDrop(e, cursor)}>
      {onDay(cursor).length ? onDay(cursor).map(ev => <button type="button" key={ev.id} className={"prj-dayItem " + ev.kind + (ev.late ? " late" : "")} onClick={() => setDetail(ev)}>
        <span className="k">{ev.kind === "task" ? <ListChecks /> : ev.kind === "milestone" ? <Flag /> : <Users />}</span>
        <span className="t"><strong data-i18n-skip="">{ev.title}</strong><small>{ev.raw.prj_projets?.reference} · {ev.raw.prj_projets?.titre}{ev.kind === "task" ? " · " + personLabel(people, ev.raw.responsable_id) + " · " + fmtDay(ev.start) + " → " + fmtDay(ev.end) : ""}</small></span>
        {ev.kind === "task" ? <Badge list={TASK_STATUSES} value={ev.raw.statut} /> : ev.kind === "milestone" ? <Badge list={MILESTONE_STATUSES} value={ev.raw.statut} /> : ev.important ? <Badge tone="warn">Importante</Badge> : null}</button>)
        : <p className="prj-muted pad">Rien de prévu ce jour.{canCreate && <> <button type="button" className="prj-link" onClick={() => startCreate(cursor)}>Créer une tâche</button></>}</p>}
    </div> : <div className="prj-year">
      {Array.from({ length: 12 }, (_, m) => { const ms = cursor.slice(0, 4) + "-" + String(m + 1).padStart(2, "0") + "-01", s = mondayOf(ms);
        return <div key={m} className="mini"><button type="button" className="mt" onClick={() => { setCursor(ms); setV("month"); }}>{monthLabel(ms)}</button>
          <div className="g">{WD.map(d => <span key={d} className="wd">{d[0]}</span>)}{Array.from({ length: 42 }, (_, i) => addDays(s, i)).map(iso => { const n = iso.slice(0, 7) === ms.slice(0, 7) ? onDay(iso).length : 0;
            return <button type="button" key={iso} className={"c" + (iso.slice(0, 7) !== ms.slice(0, 7) ? " out" : "") + (iso === today ? " today" : "") + (n ? " h" + Math.min(4, n) : "")} onClick={() => { setCursor(iso); setV("day"); }} title={n ? n + " élément(s)" : ""} tabIndex={iso.slice(0, 7) !== ms.slice(0, 7) ? -1 : 0}>{Number(iso.slice(8))}</button>; })}</div></div>; })}
    </div>}
    {canEdit && view === "roadmap" && <p className="prj-hint">Sur ordinateur, glissez une barre pour la déplacer ou tirez son bord droit pour changer l'échéance. Cliquez dessus pour voir le détail.</p>}
    {canEdit && !["year", "roadmap"].includes(view) && <p className="prj-hint">Glissez une tâche sur un autre jour pour la replanifier (sa durée est conservée). Double-cliquez sur un jour pour créer une tâche.</p>}
    {detail && <EventDetail ev={detail} people={people} onClose={() => setDetail(null)} onOpenProject={onOpenProject} />}
    {creating && <TaskForm api={api} ctx={ctx} projectId={projectId} projects={projects || []} defaults={creating} onClose={() => setCreating(null)} onSaved={() => { setCreating(null); reload(); }} />}
  </section>;
}

function EventDetail({ ev, people, onClose, onOpenProject }) {
  const r = ev.raw, p = r.prj_projets;
  return <Modal title={ev.kind === "task" ? "Tâche " + r.reference : ev.kind === "milestone" ? "Jalon" : "Réunion"} subtitle={p ? p.reference + " · " + p.titre : null} size="sm" onClose={onClose}
    icon={ev.kind === "task" ? ListChecks : ev.kind === "milestone" ? Flag : Users}
    footer={<>{onOpenProject && <button type="button" className="prj-btn go" onClick={() => { onClose(); onOpenProject(r.projet_id); }}><ExternalLink /> Ouvrir le projet</button>}<button type="button" className="prj-btn" onClick={onClose}>Fermer</button></>}>
    <dl className="prj-dl">
      <dt>Intitulé</dt><dd><strong data-i18n-skip="">{r.titre || r.nom}</strong></dd>
      {ev.kind === "task" && <><dt>Responsable</dt><dd>{personLabel(people, r.responsable_id)}</dd><dt>Période</dt><dd>{fmtDay(r.debut)} → {fmtDay(r.echeance)}{ev.late && <> <Badge tone="bad">En retard</Badge></>}</dd>
        <dt>Statut</dt><dd><Badge list={TASK_STATUSES} value={r.statut} /> · {Math.round(r.avancement)} %</dd><dt>Priorité</dt><dd><Badge list={PRIORITIES} value={r.priorite} /></dd></>}
      {ev.kind === "milestone" && <><dt>Date prévue</dt><dd>{fmtDay(r.date_prevue)}</dd><dt>Statut</dt><dd><Badge list={MILESTONE_STATUSES} value={r.statut} /></dd><dt>Responsable</dt><dd>{personLabel(people, r.responsable_id)}</dd></>}
      {ev.kind === "meeting" && <><dt>Date</dt><dd>{new Date(r.debut).toLocaleString(uiLocale(), { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Algiers" })}</dd><dt>Lieu</dt><dd>{r.lieu || "—"}</dd>
        <dt>Participants</dt><dd>{(r.participants || []).map(id => personLabel(people, id)).join(", ") || "—"}</dd></>}
    </dl>
  </Modal>;
}
