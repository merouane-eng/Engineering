// Module Gestion de projets : tableau de bord, portefeuille, calendrier global, charge de l'équipe et fiches projet.
// Chargement paresseux : chaque vue ne demande ses données qu'à l'ouverture (aucune interrogation périodique).
import React, { useEffect, useMemo, useState, Suspense } from "react";
import { FolderKanban, LayoutDashboard, Briefcase, CalendarDays, Users, Plus, Search, RefreshCw, FileSpreadsheet, AlertTriangle, CheckCircle2,
  PauseCircle, XCircle, Activity, Flag, Clock, Target, Wallet, LayoutGrid, List, ChevronLeft, ChevronRight, Timer, ShieldCheck } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ComposedChart, Line } from "recharts";
import { PROJECT_CATEGORIES, PROJECT_STATUSES, PRIORITIES, labelOf, money, pct, fmtDay, CLOSED_PROJECT } from "./projectModel.js";
import { Badge, Progress, Modal, Field, PersonSelect, Select, usePeople, personLabel, Avatar, useDebounced, Empty, download, J, useForm } from "./ui.jsx";
import { uiLang, uiLocale } from "./projectI18n.js";
import ProjectCalendar from "./ProjectCalendar.jsx";
import "./projects.css";

const ProjectDetail = React.lazy(() => import("./ProjectDetail.jsx"));
const AccessPanel = React.lazy(() => import("./AccessPanel.jsx"));
const STATUS_COLORS = { brouillon: "var(--apx-subtle)", planifie: "var(--apx-chart-5)", en_cours: "var(--apx-primary)", en_attente: "var(--apx-warning)", termine: "var(--apx-success)", annule: "var(--apx-danger)" };

export default function ProjectsModule({ api, user, preset }) {
  const [ctx, setCtx] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState(preset?.projet ? "detail" : "dashboard");
  const [projectId, setProjectId] = useState(preset?.projet || null);
  const [creating, setCreating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => { api("/api/projets/context").then(setCtx).catch(e => setError(e.message)); }, []);
  const open = id => { setProjectId(id); setView("detail"); window.scrollTo?.({ top: 0, behavior: "smooth" }); };
  const back = () => { setView("portfolio"); setProjectId(null); setRefreshKey(k => k + 1); };
  if (error && !ctx) return <div className="prj"><div className="prj-alert"><AlertTriangle />{error}</div></div>;
  if (!ctx) return <div className="prj"><div className="prj-skel" /><div className="prj-skel tall" /></div>;
  const tabs = [["dashboard", "Tableau de bord", LayoutDashboard], ["portfolio", "Portefeuille", Briefcase], ["calendar", "Calendrier", CalendarDays], ["charge", "Charge équipe", Users], ...(user?.role === "admin" ? [["acces", "Accès au module", ShieldCheck]] : [])];
  return <div className="prj">
    {view !== "detail" && <section className="prj-hero">
      <div className="prj-heroText"><span className="prj-heroLogo" aria-hidden="true"><FolderKanban /></span><span className="prj-eyebrow">Gestion de projets</span>
        <h1>Projets d'ingénierie</h1>
        <p>Installations, modifications, CAPEX et améliorations : planning, budget, risques et réception au même endroit.</p></div>
      {ctx.rights.create && <button type="button" className="prj-btn go big" onClick={() => setCreating(true)}><Plus /> Nouveau projet</button>}
    </section>}
    {view !== "detail" && <div className="prj-tabs" role="tablist">
      {tabs.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={view === id} className={view === id ? "active" : ""} onClick={() => setView(id)}><Icon />{label}</button>)}
    </div>}
    {view === "dashboard" && <Dashboard api={api} ctx={ctx} onOpen={open} key={"d" + refreshKey} />}
    {view === "portfolio" && <Portfolio api={api} ctx={ctx} onOpen={open} key={"p" + refreshKey} onCreate={() => setCreating(true)} />}
    {view === "calendar" && <ProjectCalendar api={api} ctx={ctx} onOpenProject={open} />}
    {view === "charge" && <Workload api={api} ctx={ctx} />}
    {view === "acces" && user?.role === "admin" && <Suspense fallback={<div className="prj-skel tall" />}><AccessPanel api={api} /></Suspense>}
    {view === "detail" && projectId && <Suspense fallback={<div className="prj-skel tall" />}>
      <ProjectDetail api={api} ctx={ctx} user={user} id={projectId} initialTab={preset?.projet === projectId ? preset?.tab : null} onBack={back} /></Suspense>}
    {creating && <ProjectForm ctx={ctx} api={api} onClose={() => setCreating(false)} onSaved={row => { setCreating(false); open(row.id); }} />}
  </div>;
}

function Kpi({ icon: Icon, label, value, note, tone = "accent", onClick }) {
  const Tag = onClick ? "button" : "div";
  return <Tag type={onClick ? "button" : undefined} className={"prj-kpi " + tone} onClick={onClick}>
    <span className="prj-kpiIcon"><Icon /></span><div><small>{label}</small><strong>{value}</strong>{note && <em>{note}</em>}</div></Tag>;
}

const chartTip = { contentStyle: { background: "var(--apx-surface)", border: "1px solid var(--apx-border)", borderRadius: 10, color: "var(--apx-text)", fontSize: 12 }, labelStyle: { color: "var(--apx-text)", fontWeight: 700 } };

function Dashboard({ api, ctx, onOpen }) {
  const [data, setData] = useState(null), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const load = () => { setLoading(true); api("/api/projets/dashboard").then(d => { setData(d); setError(""); }).catch(e => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(load, []);
  const people = usePeople(ctx), lang = uiLang();
  const s = useMemo(() => {
    if (!data) return null;
    const P = data.projects, by = st => P.filter(p => p.statut === st).length;
    const active = P.filter(p => !["annule", "brouillon"].includes(p.statut));
    const avg = (list, f) => { const v = list.map(f).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; };
    const bac = active.reduce((a, p) => a + (p.kpi.bac || 0), 0), ac = active.reduce((a, p) => a + (p.kpi.ac || 0), 0);
    return { total: P.length, enCours: by("en_cours"), termines: by("termine"), attente: by("en_attente"), annules: by("annule"), retard: P.filter(p => p.delayed).length,
      completion: avg(active, p => p.kpi.actual), planned: avg(active, p => p.kpi.planned), bac, ac,
      dist: PROJECT_STATUSES.map(([k, l]) => ({ key: k, name: l, value: by(k) })).filter(d => d.value),
      progress: active.filter(p => !CLOSED_PROJECT.has(p.statut)).slice(0, 10).map(p => ({ name: p.reference.replace(/^PRJ-/, ""), titre: p.titre, Réel: p.kpi.actual ?? 0, Planifié: p.kpi.planned ?? 0 })),
      budget: active.filter(p => p.kpi.bac || p.kpi.ac).slice(0, 10).map(p => ({ name: p.reference.replace(/^PRJ-/, ""), titre: p.titre, Budget: p.kpi.bac, Réel: p.kpi.ac })),
      monthly: data.monthly.map(m => ({ ...m, label: new Date(m.mois + "-01T00:00:00Z").toLocaleDateString(uiLocale(), { month: "short", timeZone: "UTC" }), taux: m.terminees ? Math.round(m.a_temps / m.terminees * 100) : null })) };
  }, [data, lang]);
  if (error && !data) return <div className="prj-alert"><AlertTriangle />{error}<button type="button" className="prj-btn" onClick={load}>Réessayer</button></div>;
  if (!s) return <div className="prj-grid"><div className="prj-skel" /><div className="prj-skel tall" /></div>;
  if (!s.total) return <Empty icon={FolderKanban} title="Aucun projet pour l'instant">Créez le premier projet avec le bouton « Nouveau projet ». Le tableau de bord se remplit automatiquement avec les tâches, jalons et dépenses saisis.</Empty>;
  return <div className="prj-dash">
    <div className="prj-sectionHead"><div><h2>Vue d'ensemble du portefeuille</h2><p>Données réelles des projets non archivés · mises à jour à chaque ouverture.</p></div>
      <button type="button" className="prj-btn" onClick={load} disabled={loading}><RefreshCw className={loading ? "spin" : ""} /> Actualiser</button></div>
    <div className="prj-kpis">
      <Kpi icon={Briefcase} label="Total projets" value={s.total} />
      <Kpi icon={Activity} label="En cours" value={s.enCours} />
      <Kpi icon={CheckCircle2} label="Terminés" value={s.termines} tone="ok" />
      <Kpi icon={AlertTriangle} label="En retard" value={s.retard} tone={s.retard ? "bad" : "ok"} note="Fin dépassée ou écart > 10 pts" />
      <Kpi icon={PauseCircle} label="En attente" value={s.attente} tone="warn" />
      <Kpi icon={XCircle} label="Annulés" value={s.annules} tone="muted" />
      <Kpi icon={Target} label="Réalisation globale" value={pct(s.completion)} note={s.planned != null ? "Planifié " + pct(s.planned) : "Sans planning"} tone="accent" />
      <Kpi icon={Wallet} label="Budget consommé" value={s.bac ? pct(Math.round(s.ac / s.bac * 1000) / 10) : "—"} note={money(s.ac) + " / " + money(s.bac)} tone={s.bac && s.ac > s.bac ? "bad" : "accent"} />
    </div>
    <div className="prj-charts">
      <section className="prj-card"><header><h3>Répartition par statut</h3></header>
        <div className="prj-chart sm"><ResponsiveContainer><PieChart><Pie data={s.dist} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} isAnimationActive={false}>
          {s.dist.map(d => <Cell key={d.key} fill={STATUS_COLORS[d.key]} stroke="var(--apx-surface)" />)}</Pie><Tooltip {...chartTip} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div></section>
      <section className="prj-card wide"><header><h3>Avancement planifié et réel</h3><small>Projets actifs (10 premiers par échéance)</small></header>
        {s.progress.length ? <div className="prj-chart"><ResponsiveContainer><BarChart data={s.progress} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="var(--apx-chart-grid)" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--apx-muted)" }} /><YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "var(--apx-muted)" }} />
          <Tooltip {...chartTip} labelFormatter={(l, p) => p?.[0]?.payload?.titre || l} formatter={v => v + " %"} /><Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Planifié" fill="var(--apx-chart-grid)" stroke="var(--apx-border-strong)" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
          <Bar dataKey="Réel" fill="var(--apx-primary)" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} /></BarChart></ResponsiveContainer></div> : <Empty title="Aucun projet actif" />}</section>
      <section className="prj-card wide"><header><h3>Budget prévu et coût réel</h3><small>DA · dépenses engagées et payées</small></header>
        {s.budget.length ? <div className="prj-chart"><ResponsiveContainer><BarChart data={s.budget} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--apx-chart-grid)" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--apx-muted)" }} /><YAxis tickFormatter={v => v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : v >= 1e3 ? Math.round(v / 1e3) + " k" : v} tick={{ fontSize: 11, fill: "var(--apx-muted)" }} />
          <Tooltip {...chartTip} labelFormatter={(l, p) => p?.[0]?.payload?.titre || l} formatter={v => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Budget" fill="var(--apx-chart-2)" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
          <Bar dataKey="Réel" fill="var(--apx-warning)" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} /></BarChart></ResponsiveContainer></div> : <Empty title="Aucun budget saisi">Renseignez le budget approuvé et les dépenses dans la fiche projet.</Empty>}</section>
      <section className="prj-card"><header><h3>Performance mensuelle</h3><small>Tâches à échéance, terminées et % à temps (12 mois)</small></header>
        <div className="prj-chart sm"><ResponsiveContainer><ComposedChart data={s.monthly} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}>
          <CartesianGrid stroke="var(--apx-chart-grid)" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--apx-muted)" }} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--apx-muted)" }} />
          <YAxis yAxisId="r" orientation="right" domain={[0, 100]} hide /><Tooltip {...chartTip} formatter={(v, n) => n === "% à temps" ? v + " %" : v} /><Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="echeances" name="À échéance" fill="var(--apx-chart-grid)" stroke="var(--apx-border-strong)" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="terminees" name="Terminées" fill="var(--apx-success)" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          <Line yAxisId="r" dataKey="taux" name="% à temps" stroke="var(--apx-primary)" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} /></ComposedChart></ResponsiveContainer></div></section>
    </div>
    <div className="prj-lists">
      <ListCard icon={Clock} title="Échéances à venir (14 jours)" empty="Aucune échéance dans les 14 prochains jours." items={data.deadlines} render={t =>
        <button type="button" key={t.id} onClick={() => onOpen(t.projet_id)}><span className="when">{fmtDay(t.echeance)}</span><span className="what"><strong data-i18n-skip="">{t.reference} · {t.titre}</strong><small>{t.projet?.reference} · {personLabel(people, t.responsable_id)}</small></span><Badge list={PRIORITIES} value={t.priorite} /></button>} />
      <ListCard icon={AlertTriangle} title="Tâches critiques" empty="Aucune tâche critique, bloquée ou en retard." items={data.critical} tone="bad" render={t =>
        <button type="button" key={t.id} onClick={() => onOpen(t.projet_id)}><span className={"when" + (t.echeance && t.echeance < data.today ? " late" : "")}>{fmtDay(t.echeance)}</span><span className="what"><strong data-i18n-skip="">{t.reference} · {t.titre}</strong><small>{t.projet?.reference} · {personLabel(people, t.responsable_id)}</small></span>{t.statut === "bloquee" ? <Badge tone="bad">Bloquée</Badge> : t.echeance && t.echeance < data.today ? <Badge tone="bad">En retard</Badge> : <Badge list={PRIORITIES} value={t.priorite} />}</button>} />
      <ListCard icon={Flag} title="Jalons à venir (60 jours)" empty="Aucun jalon à venir." items={data.milestones} render={j =>
        <button type="button" key={j.id} onClick={() => onOpen(j.projet_id)}><span className={"when" + (j.late ? " late" : "")}>{fmtDay(j.date_prevue)}</span><span className="what"><strong data-i18n-skip="">◆ {j.nom}</strong><small>{j.projet?.reference} · {j.projet?.titre}</small></span>{j.late ? <Badge tone="bad">Dépassé</Badge> : null}</button>} />
    </div>
  </div>;
}

function ListCard({ icon: Icon, title, items, render, empty, tone }) {
  return <section className={"prj-card prj-listCard " + (tone || "")}><header><h3><Icon /> {title}</h3><span className="prj-count">{items.length}</span></header>
    {items.length ? <div className="prj-rows">{items.map(render)}</div> : <p className="prj-muted pad">{empty}</p>}</section>;
}

function Portfolio({ api, ctx, onOpen, onCreate }) {
  const [q, setQ] = useState(""), dq = useDebounced(q);
  const [f, setF] = useState({ statut: "", categorie: "", priorite: "", tri: "recent", archive: false });
  const [page, setPage] = useState(0), [data, setData] = useState(null), [error, setError] = useState(""), [mode, setMode] = useState(() => localStorage.getItem("prj_view") || "cards");
  const people = usePeople(ctx);
  const size = 24;
  useEffect(() => { setPage(0); }, [dq, f]);
  useEffect(() => {
    let alive = true;
    const qs = new URLSearchParams({ q: dq, ...f, archive: f.archive ? "true" : "false", limit: size, offset: page * size });
    api("/api/projets?" + qs).then(d => { if (alive) { setData(d); setError(""); } }).catch(e => alive && setError(e.message));
    return () => { alive = false; };
  }, [dq, f, page]);
  const setMode2 = m => { setMode(m); localStorage.setItem("prj_view", m); };
  const pages = data ? Math.max(1, Math.ceil(data.total / size)) : 1;
  return <div className="prj-portfolio">
    <div className="prj-toolbar">
      <label className="prj-search"><Search /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher (référence, titre, service, unité)" aria-label="Rechercher un projet" /></label>
      <Select list={PROJECT_STATUSES} value={f.statut} onChange={v => setF({ ...f, statut: v || "" })} empty="Tous les statuts" />
      <Select list={PROJECT_CATEGORIES} value={f.categorie} onChange={v => setF({ ...f, categorie: v || "" })} empty="Toutes catégories" />
      <Select list={PRIORITIES} value={f.priorite} onChange={v => setF({ ...f, priorite: v || "" })} empty="Toutes priorités" />
      <Select list={[["recent", "Plus récents"], ["fin", "Fin prévue"], ["avancement", "Avancement"], ["reference", "Référence"]]} value={f.tri} onChange={v => setF({ ...f, tri: v || "recent" })} />
      <label className="prj-check"><input type="checkbox" checked={f.archive} onChange={e => setF({ ...f, archive: e.target.checked })} /> Archivés</label>
      <span className="prj-spacer" />
      <div className="prj-seg" role="group" aria-label="Affichage"><button type="button" className={mode === "cards" ? "active" : ""} onClick={() => setMode2("cards")} aria-label="Cartes"><LayoutGrid /></button><button type="button" className={mode === "table" ? "active" : ""} onClick={() => setMode2("table")} aria-label="Tableau"><List /></button></div>
      <button type="button" className="prj-btn" onClick={() => download("/api/projets/export?lang=" + uiLang(), "Projets.xlsx").catch(e => setError(e.message))}><FileSpreadsheet /> Excel</button>
    </div>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {!data ? <div className="prj-skel tall" /> : !data.items.length ? <Empty icon={Briefcase} title={dq || f.statut || f.categorie || f.priorite ? "Aucun projet ne correspond aux filtres" : "Aucun projet"}
      action={ctx.rights.create && !dq && <button type="button" className="prj-btn go" onClick={onCreate}><Plus /> Nouveau projet</button>} /> :
      mode === "cards" ? <div className="prj-cards">{data.items.map(p => <button type="button" key={p.id} className={"prj-pcard" + (p.delayed ? " late" : "")} onClick={() => onOpen(p.id)}>
        <div className="top"><span className="ref">{p.reference}</span><Badge list={PROJECT_STATUSES} value={p.statut} />{p.delayed && <Badge tone="bad">En retard</Badge>}</div>
        <strong className="title" data-i18n-skip="">{p.titre}</strong>
        <span className="meta">{labelOf(PROJECT_CATEGORIES, p.categorie)}{p.unite ? " · " + (ctx.localisations.find(l => l[0] === p.unite)?.[1] || p.unite) : ""}</span>
        <Progress value={p.avancement} />
        <div className="foot"><span><Avatar name={personLabel(people, p.chef_projet_id)} size={22} />{personLabel(people, p.chef_projet_id)}</span><span><CalendarDays />{fmtDay(p.fin_prevue)}</span></div>
        <div className="stats"><span><b>{Math.round(p.avancement)}%</b> avancement</span><span><b>{p.nb_terminees}/{p.nb_taches}</b> tâches</span>{p.nb_retard > 0 && <span className="bad"><b>{p.nb_retard}</b> en retard</span>}</div>
      </button>)}</div> :
        <div className="prj-tableWrap"><table className="prj-table"><thead><tr><th>Référence</th><th>Projet</th><th>Catégorie</th><th>Chef de projet</th><th>Statut</th><th>Priorité</th><th>Fin prévue</th><th style={{ width: 160 }}>Avancement</th><th className="num">Budget</th><th className="num">Coût réel</th></tr></thead>
          <tbody>{data.items.map(p => <tr key={p.id} onClick={() => onOpen(p.id)} tabIndex={0} onKeyDown={e => e.key === "Enter" && onOpen(p.id)} className={p.delayed ? "late" : ""}>
            <td className="mono">{p.reference}</td><td><strong data-i18n-skip="">{p.titre}</strong></td><td>{labelOf(PROJECT_CATEGORIES, p.categorie)}</td><td>{personLabel(people, p.chef_projet_id)}</td>
            <td><Badge list={PROJECT_STATUSES} value={p.statut} />{p.delayed && <> <Badge tone="bad">Retard</Badge></>}</td><td><Badge list={PRIORITIES} value={p.priorite} /></td><td>{fmtDay(p.fin_prevue)}</td>
            <td><Progress value={p.avancement} slim /> <small>{Math.round(p.avancement)} %</small></td><td className="num">{money(p.budget_approuve ?? p.budget_estime)}</td><td className="num">{money(p.cout_reel)}</td></tr>)}</tbody></table></div>}
    {data && data.total > size && <div className="prj-pager"><button type="button" className="prj-btn" disabled={!page} onClick={() => setPage(p => p - 1)}><ChevronLeft /></button><span>Page {page + 1} / {pages} · {data.total} projets</span><button type="button" className="prj-btn" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}><ChevronRight /></button></div>}
  </div>;
}

function Workload({ api, ctx }) {
  const [data, setData] = useState(null), [error, setError] = useState("");
  const people = usePeople(ctx);
  useEffect(() => { api("/api/projets/charge").then(setData).catch(e => setError(e.message)); }, []);
  if (error) return <div className="prj-alert"><AlertTriangle />{error}</div>;
  if (!data) return <div className="prj-skel tall" />;
  if (!data.items.length) return <Empty icon={Users} title="Aucune tâche assignée">La charge apparaît dès qu'une tâche de projet est confiée à une personne.</Empty>;
  const max = Math.max(...data.items.map(r => r.ouvertes), 1);
  return <section className="prj-card"><header><h3><Users /> Charge de l'équipe</h3><small>Tâches ouvertes de tous les projets · réalisations des 90 derniers jours</small></header>
    <div className="prj-tableWrap"><table className="prj-table"><thead><tr><th>Personne</th><th style={{ width: "32%" }}>Tâches ouvertes</th><th className="num">En retard</th><th className="num">Critiques</th><th className="num">Heures estimées</th><th className="num">Projets</th><th className="num">Terminées 90 j</th><th className="num">À temps</th></tr></thead>
      <tbody>{data.items.map(r => { const p = people.get(r.effectif_id); return <tr key={r.effectif_id}>
        <td><span className="prj-person"><Avatar name={p?.nom || "?"} />{p ? <span><strong>{p.nom}</strong><small>{p.fonction}</small></span> : <span className="prj-muted">Personne inactive</span>}</span></td>
        <td><span className="prj-load"><i style={{ width: r.ouvertes / max * 100 + "%" }} className={r.en_retard ? "bad" : r.ouvertes > 8 ? "warn" : ""} /><b>{r.ouvertes}</b></span></td>
        <td className={"num" + (r.en_retard ? " bad" : "")}>{r.en_retard}</td><td className="num">{r.critiques}</td><td className="num"><Timer className="ico" /> {Math.round(r.heures)} h</td><td className="num">{r.projets}</td>
        <td className="num">{r.terminees_90j}</td><td className="num">{r.terminees_90j ? Math.round(r.a_temps_90j / r.terminees_90j * 100) + " %" : "—"}</td></tr>; })}</tbody></table></div></section>;
}

export function ProjectForm({ ctx, api, project, onClose, onSaved }) {
  const isEdit = !!project;
  const init = project || { categorie: "installation", priorite: "moyenne", statut: "planifie", etape: "creation" };
  const { values: v, set, bind } = useForm({ ...init });
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const people = ctx.people;
  const submit = async e => {
    e.preventDefault(); setError("");
    if (!String(v.titre || "").trim()) return setError("Le titre du projet est obligatoire.");
    if (v.debut_prevu && v.fin_prevue && v.fin_prevue < v.debut_prevu) return setError("La fin prévue est avant le début prévu.");
    setBusy(true);
    try {
      const fields = ["titre", "description", "categorie", "type_projet", "chef_projet_id", "service", "unite", "debut_prevu", "fin_prevue", "debut_reel", "fin_reelle", "priorite", "statut", "etape", "budget_estime", "budget_approuve", "objectifs", "livrables", "specifications"];
      const body = Object.fromEntries(fields.filter(k => isEdit ? String(v[k] ?? "") !== String(project[k] ?? "") : v[k] != null && v[k] !== "").map(k => [k, v[k] === "" ? null : v[k]]));
      const row = isEdit ? await api("/api/projets/" + project.id, { method: "PATCH", body: J(body) }) : await api("/api/projets", { method: "POST", body: J({ ...body, membres: members }) });
      onSaved(row);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const services = [...new Set(people.map(p => p.service).filter(Boolean))].sort();
  return <Modal title={isEdit ? "Modifier le projet " + project.reference : "Nouveau projet"} subtitle={isEdit ? project.titre : "La référence PRJ-AAAA-NNN est attribuée automatiquement."} icon={FolderKanban} size="lg" onClose={onClose}
    footer={<><button type="button" className="prj-btn" onClick={onClose}>Annuler</button><button type="submit" form="prj-form" className="prj-btn go" disabled={busy}>{busy ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer le projet"}</button></>}>
    <form id="prj-form" className="prj-form" onSubmit={submit}>
      {error && <div className="prj-alert wide"><AlertTriangle />{error}</div>}
      <fieldset><legend>Identification</legend>
        <Field label="Titre du projet" required wide><input {...bind("titre")} maxLength={200} placeholder="Ex. Installation d'une nouvelle remplisseuse U4" /></Field>
        <Field label="Catégorie" required><Select list={PROJECT_CATEGORIES} value={v.categorie} onChange={x => set("categorie", x)} /></Field>
        <Field label="Type de projet" hint="Libre : CAPEX, OPEX, réglementaire…"><input {...bind("type_projet")} maxLength={200} /></Field>
        <Field label="Priorité"><Select list={PRIORITIES} value={v.priorite} onChange={x => set("priorite", x)} /></Field>
        <Field label="Statut"><Select list={PROJECT_STATUSES} value={v.statut} onChange={x => set("statut", x)} /></Field>
        <Field label="Description" wide><textarea {...bind("description")} rows={3} /></Field>
      </fieldset>
      <fieldset><legend>Organisation</legend>
        <Field label="Chef de projet"><PersonSelect people={people} value={v.chef_projet_id} onChange={x => set("chef_projet_id", x)} /></Field>
        <Field label="Département"><input {...bind("service")} list="prj-services" maxLength={200} /><datalist id="prj-services">{services.map(s => <option key={s} value={s} />)}</datalist></Field>
        <Field label="Unité / localisation"><Select list={ctx.localisations} value={v.unite} onChange={x => set("unite", x)} empty="— Aucune —" /></Field>
        <Field label="Étape du workflow"><Select list={ctx.stages} value={v.etape} onChange={x => set("etape", x)} /></Field>
        {!isEdit && <Field label="Équipe du projet" wide hint="Ctrl / Cmd + clic pour en choisir plusieurs. L'équipe reste modifiable dans l'onglet Équipe.">
          <select multiple value={members} onChange={e => setMembers([...e.target.selectedOptions].map(o => o.value))} size={5}>{people.map(p => <option key={p.id} value={p.id}>{p.nom}{p.fonction ? " — " : ""}{p.fonction}</option>)}</select></Field>}
      </fieldset>
      <fieldset><legend>Planning</legend>
        <Field label="Début prévu"><input type="date" {...bind("debut_prevu")} /></Field>
        <Field label="Fin prévue"><input type="date" {...bind("fin_prevue")} min={v.debut_prevu || undefined} /></Field>
        {isEdit && <><Field label="Début réel"><input type="date" {...bind("debut_reel")} /></Field><Field label="Fin réelle"><input type="date" {...bind("fin_reelle")} /></Field></>}
      </fieldset>
      <fieldset><legend>Budget (DA)</legend>
        <Field label="Budget estimé"><input type="number" min="0" step="0.01" inputMode="decimal" {...bind("budget_estime")} /></Field>
        <Field label="Budget approuvé" hint="Sert de référence (BAC) pour le CPI et l'utilisation du budget."><input type="number" min="0" step="0.01" inputMode="decimal" {...bind("budget_approuve")} /></Field>
      </fieldset>
      <fieldset><legend>Contenu technique</legend>
        <Field label="Objectifs" wide><textarea {...bind("objectifs")} rows={3} /></Field>
        <Field label="Livrables attendus" wide><textarea {...bind("livrables")} rows={3} /></Field>
        <Field label="Spécifications techniques" wide><textarea {...bind("specifications")} rows={3} /></Field>
      </fieldset>
    </form>
  </Modal>;
}
