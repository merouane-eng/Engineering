// Fiche projet : en-tête, workflow, indicateurs (SPI, CPI…), onglets.
import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Pencil, FileSpreadsheet, Printer, Archive, ArchiveRestore, Trash2, AlertTriangle, LayoutDashboard, ListChecks, GanttChart, CalendarDays, Flag, Users,
  Wallet, Boxes, ShieldAlert, Bug, FileText, MessagesSquare, ClipboardCheck, History, Plus, Search, LayoutGrid, Table2, Link2, X, Send, Check, CornerDownRight, Target } from "lucide-react";
import { PROJECT_CATEGORIES, PROJECT_STATUSES, TASK_STATUSES, PRIORITIES, labelOf, money, pct, decimal, fmtDay, projectKpis, rollupTasks, taskOverdue, DONE_TASK, MILESTONE_STATUSES,
  EXPENSE_CATEGORIES, EXPENSE_STATUSES, RISK_STATUSES, RISK_LEVELS, riskLevel, ISSUE_STATUSES } from "./projectModel.js";
import { Badge, Progress, Modal, Field, PersonSelect, Select, usePeople, personLabel, Avatar, useConfirm, Empty, download, J, useDebounced } from "./ui.jsx";
import { ProjectForm } from "./ProjectsModule.jsx";
import { tr, fromUi, uiLang, uiLocale } from "./projectI18n.js";
import TaskForm from "./TaskForm.jsx";
import Gantt from "./Gantt.jsx";
import ProjectCalendar from "./ProjectCalendar.jsx";
import { Milestones, Budget, Resources, Risks, Issues, Meetings, Reception, Documents, Activity } from "./Sections.jsx";

const TABS = [["synthese", "Synthèse", LayoutDashboard], ["taches", "Tâches", ListChecks], ["gantt", "Gantt", GanttChart], ["calendrier", "Calendrier", CalendarDays], ["jalons", "Jalons", Flag],
  ["equipe", "Équipe", Users], ["budget", "Budget", Wallet], ["ressources", "Ressources", Boxes], ["risques", "Risques", ShieldAlert], ["problemes", "Problèmes", Bug],
  ["documents", "Documents", FileText], ["reunions", "Réunions", MessagesSquare], ["reception", "Réception et clôture", ClipboardCheck], ["historique", "Historique", History]];

export default function ProjectDetail({ api, ctx, user, id, initialTab, onBack }) {
  const [data, setData] = useState(null), [error, setError] = useState("");
  const [tab, setTab] = useState(initialTab && TABS.some(t => t[0] === initialTab) ? initialTab : "synthese");
  const [editing, setEditing] = useState(false), [taskForm, setTaskForm] = useState(null), [taskOpen, setTaskOpen] = useState(null), [report, setReport] = useState(false);
  const [confirmNode, ask] = useConfirm();
  const people = usePeople(ctx);
  const today = ctx.today;
  const load = () => api("/api/projets/" + id).then(d => { setData(d); setError(""); }).catch(e => setError(e.message));
  useEffect(() => { load(); }, [id]);
  const tasks = useMemo(() => data ? rollupTasks(data.taches) : [], [data]);
  const kpi = useMemo(() => data ? projectKpis({ project: data.projet, tasks: data.taches, today, actualCost: data.projet.cout_reel }) : null, [data, today]);
  if (error && !data) return <div className="prj-alert"><AlertTriangle />{error}<button type="button" className="prj-btn" onClick={onBack}>Retour</button></div>;
  if (!data) return <div className="prj-skel tall" />;
  const p = data.projet, R = ctx.rights;
  const patch = async (body, question) => {
    if (question && !(await ask(question, { danger: false, confirm: "Confirmer" }))) return;
    try { await api("/api/projets/" + p.id, { method: "PATCH", body: J(body) }); load(); } catch (e) { setError(e.message); }
  };
  const moveTask = async (t, body) => { try { await api("/api/projets/taches/" + t.id, { method: "PATCH", body: J(body) }); load(); } catch (e) { setError(e.message); load(); } };
  const removeProject = async () => {
    if (!(await ask("Supprimer définitivement le projet " + p.reference + " avec toutes ses tâches, jalons, dépenses, risques, documents et son historique ? Préférez l'archivage si vous voulez le conserver.", { confirm: "Supprimer définitivement" }))) return;
    try { await api("/api/projets/" + p.id, { method: "DELETE" }); onBack(); } catch (e) { setError(e.message); }
  };
  const stageIndex = Math.max(0, ctx.stages.findIndex(s => s[0] === p.etape));
  const late = kpi.scheduleVariance != null && kpi.scheduleVariance < -10 || (p.fin_prevue && p.fin_prevue < today && !["termine", "annule"].includes(p.statut));
  const ms = data.jalons, msDone = ms.filter(m => m.statut === "atteint").length;
  return <div className="prj-detail">
    <section className="prj-head">
      <div className="prj-headTop">
        <button type="button" className="prj-btn" onClick={onBack}><ArrowLeft /> Portefeuille</button>
        <span className="prj-spacer" />
        {R.edit && <button type="button" className="prj-btn" onClick={() => setEditing(true)}><Pencil /> Modifier</button>}
        <button type="button" className="prj-btn" onClick={() => setReport(true)}><Printer /> Rapport PDF</button>
        <button type="button" className="prj-btn" onClick={() => download("/api/projets/" + p.id + "/export?lang=" + uiLang(), p.reference + ".xlsx").catch(e => setError(e.message))}><FileSpreadsheet /> Excel</button>
        {R.edit && <button type="button" className="prj-btn" onClick={() => patch({ archive: !p.archive }, p.archive ? null : "Archiver ce projet ? Il disparaît du tableau de bord et du portefeuille actif (réversible).")}>{p.archive ? <><ArchiveRestore /> Désarchiver</> : <><Archive /> Archiver</>}</button>}
        {R.delete && <button type="button" className="prj-btn danger" onClick={removeProject}><Trash2 /> Supprimer</button>}
      </div>
      <div className="prj-headMain">
        <div><span className="prj-ref">{p.reference}</span>
          <h1 data-i18n-skip="">{p.titre}</h1>
          <div className="prj-tags"><Badge list={PROJECT_STATUSES} value={p.statut} /><Badge list={PRIORITIES} value={p.priorite}>{uiLang() === "en" ? tr(labelOf(PRIORITIES, p.priorite)) + " priority" : "Priorité " + labelOf(PRIORITIES, p.priorite).toLowerCase()}</Badge><Badge tone="info">{labelOf(PROJECT_CATEGORIES, p.categorie)}</Badge>
            {late && <Badge tone="bad">En retard</Badge>}{p.archive && <Badge tone="muted">Archivé</Badge>}</div>
          <p className="prj-headMeta"><span><Avatar name={personLabel(people, p.chef_projet_id)} size={22} /> {personLabel(people, p.chef_projet_id)}</span>{p.service && <span>{p.service}</span>}{p.unite && <span>{ctx.localisations.find(l => l[0] === p.unite)?.[1] || p.unite}</span>}
            <span><CalendarDays /> {fmtDay(p.debut_prevu)} → {fmtDay(p.fin_prevue)}</span></p></div>
        <div className="prj-ring" title="Avancement réel / planifié"><Ring value={kpi.actual} planned={kpi.planned} /><div><strong>{pct(kpi.actual)}</strong><small>réalisé</small><small>Planifié {pct(kpi.planned)}</small></div></div>
      </div>
      <ol className="prj-stepper" aria-label="Workflow du projet">{ctx.stages.map(([code, label], i) => <li key={code} className={i < stageIndex ? "done" : i === stageIndex ? "current" : ""}>
        <button type="button" disabled={!R.edit || i === stageIndex} onClick={() => patch({ etape: code }, "Passer le projet à l'étape « " + label + " » ?")}><span>{i < stageIndex ? <Check /> : i + 1}</span><em>{label}</em></button></li>)}</ol>
    </section>
    {error && <div className="prj-alert"><AlertTriangle />{error}<button type="button" className="prj-icon" onClick={() => setError("")} aria-label="Fermer"><X /></button></div>}
    <div className="prj-kpis six">
      <KpiBox label="Écart de planning" value={kpi.scheduleVariance == null ? "—" : (kpi.scheduleVariance > 0 ? "+" : "") + decimal(kpi.scheduleVariance) + " pts"} tone={kpi.scheduleVariance == null ? "muted" : kpi.scheduleVariance < -10 ? "bad" : kpi.scheduleVariance < 0 ? "warn" : "ok"} note="Réel − planifié" />
      <KpiBox label="SPI" value={kpi.spi == null ? "—" : decimal(kpi.spi)} tone={kpi.spi == null ? "muted" : kpi.spi < .9 ? "bad" : kpi.spi < 1 ? "warn" : "ok"} note="Performance délais (EV / PV)" />
      <KpiBox label="CPI" value={kpi.cpi == null ? "—" : decimal(kpi.cpi)} tone={kpi.cpi == null ? "muted" : kpi.cpi < .9 ? "bad" : kpi.cpi < 1 ? "warn" : "ok"} note="Performance coûts (EV / AC)" />
      <KpiBox label="Budget utilisé" value={pct(kpi.budgetUse)} tone={kpi.budgetUse == null ? "muted" : kpi.budgetUse > 100 ? "bad" : kpi.budgetUse > 90 ? "warn" : "ok"} note={money(kpi.ac) + " / " + money(kpi.bac || null)} />
      <KpiBox label="Tâches en retard" value={kpi.overdue + " / " + kpi.openTasks} tone={kpi.overdue ? "bad" : "ok"} note={pct(kpi.overdueRate) + " des tâches ouvertes"} />
      <KpiBox label="Jalons atteints" value={msDone + " / " + ms.length} tone="accent" note={kpi.onTimeRate == null ? "Tâches à temps : —" : "Tâches à temps : " + pct(kpi.onTimeRate)} />
    </div>
    <div className="prj-tabs scroll" role="tablist">{TABS.map(([k, l, Icon]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}><Icon />{l}
      {k === "taches" && <em>{data.taches.length}</em>}{k === "jalons" && ms.length > 0 && <em>{ms.length}</em>}</button>)}</div>

    {tab === "synthese" && <Overview p={p} kpi={kpi} tasks={tasks} people={people} today={today} membres={data.membres} R={R} onPatch={patch} onOpenTask={t => setTaskOpen(t)} jalons={ms} />}
    {tab === "taches" && <TasksView api={api} ctx={ctx} p={p} tasks={tasks} deps={data.dependances} people={people} today={today} R={R}
      onNew={defaults => setTaskForm({ defaults })} onOpen={t => setTaskOpen(t)} onMove={moveTask} />}
    {tab === "gantt" && <section className="prj-card flush"><Gantt tasks={tasks} milestones={ms} deps={data.dependances} people={people} today={today} canEdit={R.edit} onMove={moveTask} onOpenTask={t => setTaskOpen(t)} project={p} /></section>}
    {tab === "calendrier" && <ProjectCalendar api={api} ctx={ctx} projectId={p.id} onChanged={load} onOpenTask={t => setTaskOpen(t)} />}
    {tab === "jalons" && <Milestones api={api} ctx={ctx} project={p} people={people} today={today} onChanged={load} />}
    {tab === "equipe" && <Team api={api} ctx={ctx} p={p} membres={data.membres} tasks={data.taches} people={people} today={today} R={R} onChanged={load} />}
    {tab === "budget" && <Budget api={api} ctx={ctx} project={p} people={people} onChanged={load} />}
    {tab === "ressources" && <Resources api={api} ctx={ctx} project={p} people={people} />}
    {tab === "risques" && <Risks api={api} ctx={ctx} project={p} people={people} />}
    {tab === "problemes" && <Issues api={api} ctx={ctx} project={p} people={people} today={today} />}
    {tab === "documents" && <Documents api={api} ctx={ctx} project={p} />}
    {tab === "reunions" && <Meetings api={api} ctx={ctx} project={p} people={people} onCreateAction={r => setTaskForm({ defaults: { reunion_id: r.id, titre: "Action — " + r.titre, debut: today } })} />}
    {tab === "reception" && <Reception api={api} ctx={ctx} project={p} people={people} onChanged={load} onProjectPatch={patch} />}
    {tab === "historique" && <Activity api={api} ctx={ctx} project={p} />}

    {editing && <ProjectForm ctx={ctx} api={api} project={p} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
    {taskForm && <TaskForm api={api} ctx={ctx} projectId={p.id} task={taskForm.task} parents={tasks.filter(t => !t.parent_id)} defaults={taskForm.defaults} onClose={() => setTaskForm(null)} onSaved={() => { setTaskForm(null); load(); }} />}
    {taskOpen && <TaskDrawer api={api} ctx={ctx} p={p} task={tasks.find(t => t.id === taskOpen.id) || taskOpen} tasks={tasks} deps={data.dependances} people={people} today={today} R={R}
      onClose={() => setTaskOpen(null)} onEdit={t => { setTaskOpen(null); setTaskForm({ task: t }); }} onAddSub={t => { setTaskOpen(null); setTaskForm({ defaults: { parent_id: t.id, debut: t.debut, echeance: t.echeance } }); }} onChanged={load} ask={ask} />}
    {report && <ReportDialog api={api} p={p} kpi={kpi} tasks={tasks} jalons={ms} people={people} today={today} ctx={ctx} onClose={() => setReport(false)} />}
    {confirmNode}
  </div>;
}

function KpiBox({ label, value, note, tone = "accent" }) {
  return <div className={"prj-kpi compact " + tone}><div><small>{label}</small><strong>{value}</strong>{note && <em>{note}</em>}</div></div>;
}
function Ring({ value, planned, size = 84 }) {
  const r = 34, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, Number(value) || 0)), pl = planned == null ? null : Math.max(0, Math.min(100, planned));
  return <svg width={size} height={size} viewBox="0 0 84 84" className="prj-ringSvg" aria-hidden="true"><circle cx="42" cy="42" r={r} className="track" />
    {pl != null && <circle cx="42" cy="42" r={r} className="plan" strokeDasharray={c} strokeDashoffset={c * (1 - pl / 100)} transform="rotate(-90 42 42)" />}
    <circle cx="42" cy="42" r={r - 7} className={"bar " + (pl != null && v < pl - 10 ? "bad" : pl != null && v < pl ? "warn" : "ok")} strokeDasharray={2 * Math.PI * (r - 7)} strokeDashoffset={2 * Math.PI * (r - 7) * (1 - v / 100)} transform="rotate(-90 42 42)" /></svg>;
}

function Overview({ p, kpi, tasks, people, today, membres, R, onPatch, onOpenTask, jalons }) {
  const [manual, setManual] = useState(String(p.avancement ?? 0));
  const next = tasks.filter(t => !DONE_TASK.has(t.statut)).sort((a, b) => String(a.echeance || "9").localeCompare(String(b.echeance || "9"))).slice(0, 8);
  const block = (title, text) => <div className="prj-textBlock"><h4>{title}</h4>{text ? <p data-i18n-skip="">{text}</p> : <p className="prj-muted">Non renseigné.</p>}</div>;
  return <div className="prj-overview">
    <section className="prj-card"><header><h3>Description et objectifs</h3></header>
      {block("Description", p.description)}{block("Objectifs", p.objectifs)}{block("Livrables attendus", p.livrables)}{block("Spécifications techniques", p.specifications)}</section>
    <div className="prj-col">
      <section className="prj-card"><header><h3><Target /> Avancement</h3></header>
        <div className="prj-progressBig"><Progress value={kpi.actual} planned={kpi.planned} /><span>Réel <b>{pct(kpi.actual)}</b> · Planifié <b>{pct(kpi.planned)}</b></span></div>
        <p className="prj-muted small">{p.avancement_manuel ? "Avancement saisi à la main." : "Calculé automatiquement : moyenne des tâches principales pondérée par leur poids (les sous-tâches alimentent leur tâche mère)."}</p>
        {R.edit && <div className="prj-inline">{p.avancement_manuel ? <><input type="number" min="0" max="100" value={manual} onChange={e => setManual(e.target.value)} aria-label="Avancement manuel" /><button type="button" className="prj-btn" onClick={() => onPatch({ avancement: manual })}>Enregistrer</button>
          <button type="button" className="prj-btn" onClick={() => onPatch({ avancement_manuel: false })}>Revenir au calcul automatique</button></> : <button type="button" className="prj-btn" onClick={() => onPatch({ avancement_manuel: true })}>Saisir l'avancement à la main</button>}</div>}
        <dl className="prj-dl two">
          <dt>Création</dt><dd>{fmtDay(p.date_creation)}</dd><dt>Début prévu / réel</dt><dd>{fmtDay(p.debut_prevu)} / {fmtDay(p.debut_reel)}</dd>
          <dt>Fin prévue / réelle</dt><dd>{fmtDay(p.fin_prevue)} / {fmtDay(p.fin_reelle)}</dd><dt>Budget estimé / approuvé</dt><dd>{money(p.budget_estime)} / {money(p.budget_approuve)}</dd>
          <dt>Coût réel (AC)</dt><dd>{money(kpi.ac)}</dd><dt>Valeur acquise (EV)</dt><dd>{money(kpi.ev)}</dd><dt>Écart de coût (CV)</dt><dd className={kpi.cv < 0 ? "prj-late" : ""}>{kpi.cv == null ? "—" : money(kpi.cv)}</dd>
          <dt>Écart de délai (SV)</dt><dd className={kpi.sv < 0 ? "prj-late" : ""}>{kpi.sv == null ? "—" : money(kpi.sv)}</dd><dt>Équipe</dt><dd>{membres.length} personne(s)</dd><dt>Créé par</dt><dd>{p.cree_par || "—"}</dd>
        </dl></section>
      <section className="prj-card"><header><h3><ListChecks /> Prochaines tâches</h3></header>
        {next.length ? <div className="prj-rows">{next.map(t => <button type="button" key={t.id} onClick={() => onOpenTask(t)}><span className={"when" + (taskOverdue(t, today) ? " late" : "")}>{fmtDay(t.echeance)}</span>
          <span className="what"><strong data-i18n-skip="">{t.reference} · {t.titre}</strong><small>{personLabel(people, t.responsable_id)}</small></span><Badge list={TASK_STATUSES} value={t.statut} /></button>)}</div> : <p className="prj-muted pad">Aucune tâche ouverte.</p>}</section>
      <section className="prj-card"><header><h3><Flag /> Jalons</h3></header>
        {jalons.length ? <div className="prj-rows">{jalons.map(j => <div key={j.id} className="row"><span className={"when" + (!["atteint", "annule"].includes(j.statut) && j.date_prevue < today ? " late" : "")}>{fmtDay(j.date_prevue)}</span><span className="what"><strong data-i18n-skip="">◆ {j.nom}</strong></span><Badge list={MILESTONE_STATUSES} value={j.statut} /></div>)}</div> : <p className="prj-muted pad">Aucun jalon.</p>}</section>
    </div>
  </div>;
}

const KANBAN = ["a_faire", "planifiee", "en_cours", "en_attente", "bloquee", "en_revue", "terminee"];
function TasksView({ api, ctx, p, tasks, deps, people, today, R, onNew, onOpen, onMove }) {
  const [mode, setMode] = useState(() => localStorage.getItem("prj_tasks_view") || "table");
  const [q, setQ] = useState(""), dq = useDebounced(q, 200), [who, setWho] = useState(""), [st, setSt] = useState(""), [showCancelled, setShowCancelled] = useState(false);
  const setM = m => { setMode(m); localStorage.setItem("prj_tasks_view", m); };
  const filtered = tasks.filter(t => (!dq || (t.reference + " " + t.titre).toLowerCase().includes(dq.toLowerCase())) && (!who || t.responsable_id === who) && (!st || t.statut === st) && (showCancelled || st === "annulee" || t.statut !== "annulee"));
  const ordered = useMemo(() => { const top = filtered.filter(t => !t.parent_id), out = []; for (const t of top) { out.push(t); out.push(...filtered.filter(k => k.parent_id === t.id)); }
    out.push(...filtered.filter(k => k.parent_id && !top.some(t => t.id === k.parent_id))); return out; }, [filtered]);
  const drag = React.useRef(null);
  const assigned = [...new Set(tasks.map(t => t.responsable_id).filter(Boolean))].map(id => [id, personLabel(people, id)]);
  return <section className="prj-card">
    <header><h3><ListChecks /> Tâches et sous-tâches</h3><div className="prj-actions">
      <div className="prj-seg"><button type="button" className={mode === "table" ? "active" : ""} onClick={() => setM("table")}><Table2 /> Tableau</button><button type="button" className={mode === "kanban" ? "active" : ""} onClick={() => setM("kanban")}><LayoutGrid /> Kanban</button></div>
      {R.create && <button type="button" className="prj-btn go" onClick={() => onNew({})}><Plus /> Nouvelle tâche</button>}</div></header>
    <div className="prj-toolbar compact"><label className="prj-search"><Search /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher une tâche" /></label>
      <Select list={assigned} value={who} onChange={x => setWho(x || "")} empty="Tous les responsables" /><Select list={TASK_STATUSES} value={st} onChange={x => setSt(x || "")} empty="Tous statuts" />
      <label className="prj-check"><input type="checkbox" checked={showCancelled} onChange={e => setShowCancelled(e.target.checked)} /> Annulées</label></div>
    {!tasks.length ? <Empty icon={ListChecks} title="Aucune tâche" action={R.create && <button type="button" className="prj-btn go" onClick={() => onNew({})}><Plus /> Créer la première tâche</button>}>Découpez le projet en tâches et sous-tâches : l'avancement du projet est calculé à partir d'elles.</Empty>
      : mode === "table" ? <div className="prj-tableWrap"><table className="prj-table"><thead><tr><th>Réf.</th><th>Tâche</th><th>Responsable</th><th>Début</th><th>Échéance</th><th>Priorité</th><th>Statut</th><th style={{ width: 150 }}>Avancement</th><th className="num">Poids</th><th className="num">Dépend de</th></tr></thead>
        <tbody>{ordered.map(t => { const late = taskOverdue(t, today), d = deps.filter(x => x.tache_id === t.id).map(x => tasks.find(y => y.id === x.depend_de_id)?.reference).filter(Boolean);
          return <tr key={t.id} className={(late ? "late " : "") + (t.parent_id ? "sub" : "")} onClick={() => onOpen(t)} tabIndex={0} onKeyDown={e => e.key === "Enter" && onOpen(t)}>
            <td className="mono">{t.reference}</td><td>{t.parent_id && <CornerDownRight className="ico" />}<strong data-i18n-skip="">{t.titre}</strong>{t.sous_taches ? <small className="prj-sub">{t.sous_taches} sous-tâche(s)</small> : null}</td>
            <td>{personLabel(people, t.responsable_id)}</td><td>{fmtDay(t.debut)}</td><td className={late ? "prj-late" : ""}>{fmtDay(t.echeance)}</td><td><Badge list={PRIORITIES} value={t.priorite} /></td>
            <td>{R.edit ? <select className={"prj-inlineSelect " + (TASK_STATUSES.find(s => s[0] === t.statut)?.[2] || "")} value={t.statut} onClick={e => e.stopPropagation()} onChange={e => onMove(t, { statut: e.target.value })} aria-label="Statut">{TASK_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select> : <Badge list={TASK_STATUSES} value={t.statut} />}</td>
            <td><Progress value={t.avancement} slim /> <small>{Math.round(t.avancement)} %</small></td><td className="num">{t.poids}</td><td className="num">{d.join(", ") || "—"}</td></tr>; })}</tbody></table></div>
      : <div className="prj-kanban">{KANBAN.map(s => { const col = filtered.filter(t => t.statut === s);
        return <div key={s} className={"col " + (TASK_STATUSES.find(x => x[0] === s)?.[2] || "")} onDragOver={e => R.edit && e.preventDefault()} onDrop={e => { e.preventDefault(); const t = drag.current; drag.current = null; if (t && t.statut !== s) onMove(t, { statut: s }); }}>
          <header><span>{labelOf(TASK_STATUSES, s)}</span><em>{col.length}</em></header>
          {col.map(t => <button type="button" key={t.id} draggable={R.edit} onDragStart={e => { drag.current = t; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(t.id)); }} className={"prj-kcard" + (taskOverdue(t, today) ? " late" : "")} onClick={() => onOpen(t)}>
            <span className="top"><span className="mono">{t.reference}</span><Badge list={PRIORITIES} value={t.priorite} /></span><strong data-i18n-skip="">{t.titre}</strong>
            {t.parent_id && <small className="prj-sub"><CornerDownRight className="ico" />{tasks.find(x => x.id === t.parent_id)?.reference}</small>}
            <Progress value={t.avancement} slim /><span className="foot"><Avatar name={personLabel(people, t.responsable_id)} size={22} /><span className={taskOverdue(t, today) ? "prj-late" : ""}><CalendarDays />{fmtDay(t.echeance)}</span></span></button>)}
          {R.create && s === "a_faire" && <button type="button" className="prj-kadd" onClick={() => onNew({ statut: s })}><Plus /> Ajouter</button>}
        </div>; })}</div>}
    {R.edit && mode === "kanban" && <p className="prj-hint">Glissez une carte dans une autre colonne pour changer son statut. Une tâche terminée passe à 100 %.</p>}
  </section>;
}

function TaskDrawer({ api, ctx, p, task: t, tasks, deps, people, today, R, onClose, onEdit, onAddSub, onChanged, ask }) {
  const [comments, setComments] = useState(null), [text, setText] = useState(""), [dep, setDep] = useState(""), [depType, setDepType] = useState("FS"), [error, setError] = useState("");
  const loadComments = () => api("/api/projets/" + p.id + "/commentaires?cible_type=tache&cible_id=" + t.id).then(setComments).catch(e => setError(e.message));
  useEffect(() => { loadComments(); const k = e => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [t.id]);
  const subs = tasks.filter(x => x.parent_id === t.id), before = deps.filter(d => d.tache_id === t.id), after = deps.filter(d => d.depend_de_id === t.id);
  const ref = id => tasks.find(x => x.id === id);
  const run = async (fn) => { setError(""); try { await fn(); onChanged(); } catch (e) { setError(e.message); } };
  const del = async () => { if (!(await ask("Supprimer la tâche " + t.reference + (subs.length ? " et ses " + subs.length + " sous-tâche(s)" : "") + " ?", { confirm: "Supprimer" }))) return;
    await run(() => api("/api/projets/taches/" + t.id, { method: "DELETE" })); onClose(); };
  const late = taskOverdue(t, today);
  return <div className="prj-overlay side" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <aside className="prj-drawer" role="dialog" aria-modal="true" aria-label={"Tâche " + t.reference}>
      <header><div><span className="prj-ref">{t.reference}{t.parent_id ? " · sous-tâche de " + (ref(t.parent_id)?.reference || "") : ""}</span><h3 data-i18n-skip="">{t.titre}</h3>
        <div className="prj-tags"><Badge list={TASK_STATUSES} value={t.statut} /><Badge list={PRIORITIES} value={t.priorite} />{late && <Badge tone="bad">En retard</Badge>}</div></div>
        <button type="button" className="prj-modalClose" onClick={onClose} aria-label="Fermer"><X /></button></header>
      <div className="prj-drawerBody">
        {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
        <div className="prj-actions">{R.edit && <button type="button" className="prj-btn" onClick={() => onEdit(t)}><Pencil /> Modifier</button>}
          {R.edit && t.statut !== "terminee" && <button type="button" className="prj-btn go" onClick={() => run(() => api("/api/projets/taches/" + t.id, { method: "PATCH", body: J({ statut: "terminee" }) }))}><Check /> Terminer</button>}
          {R.create && !t.parent_id && <button type="button" className="prj-btn" onClick={() => onAddSub(t)}><Plus /> Sous-tâche</button>}
          {R.edit && <button type="button" className="prj-btn danger" onClick={del}><Trash2 /></button>}</div>
        <Progress value={t.avancement} />
        <dl className="prj-dl two">
          <dt>Responsable</dt><dd>{personLabel(people, t.responsable_id)}</dd><dt>Département</dt><dd>{t.service || "—"}</dd>
          <dt>Début</dt><dd>{fmtDay(t.debut)}</dd><dt>Échéance</dt><dd className={late ? "prj-late" : ""}>{fmtDay(t.echeance)}</dd>
          <dt>Avancement</dt><dd>{Math.round(t.avancement)} %{t.sous_taches ? " (calculé depuis les sous-tâches)" : ""}</dd><dt>Poids</dt><dd>{t.poids}</dd>
          <dt>Durée estimée</dt><dd>{t.duree_estimee_h != null ? t.duree_estimee_h + " h" : "—"}</dd><dt>Durée réelle</dt><dd>{t.duree_reelle_h != null ? t.duree_reelle_h + " h" : "—"}</dd>
          <dt>Terminée le</dt><dd>{fmtDay(t.terminee_le)}</dd><dt>Créée par</dt><dd>{t.cree_par || "—"}</dd>
        </dl>
        {t.description && <div className="prj-textBlock"><h4>Description</h4><p data-i18n-skip="">{t.description}</p></div>}
        {subs.length > 0 && <div className="prj-textBlock"><h4>Sous-tâches ({subs.length})</h4>{subs.map(s => <div key={s.id} className="prj-subRow"><span className="mono">{s.reference}</span><span data-i18n-skip="">{s.titre}</span><Badge list={TASK_STATUSES} value={s.statut} /><Progress value={s.avancement} slim /></div>)}</div>}
        <div className="prj-textBlock"><h4><Link2 /> Dépendances</h4>
          {before.map(d => <div key={"b" + d.depend_de_id} className="prj-subRow"><span>Après</span><strong>{ref(d.depend_de_id)?.reference} · {ref(d.depend_de_id)?.titre}</strong><em>{d.type_lien}</em>
            {R.edit && <button type="button" className="prj-icon danger" aria-label="Retirer la dépendance" onClick={() => run(() => api("/api/projets/taches/" + t.id + "/dependances/" + d.depend_de_id, { method: "DELETE" }))}><X /></button>}</div>)}
          {after.map(d => <div key={"a" + d.tache_id} className="prj-subRow muted"><span>Bloque</span><strong>{ref(d.tache_id)?.reference} · {ref(d.tache_id)?.titre}</strong><em>{d.type_lien}</em></div>)}
          {!before.length && !after.length && <p className="prj-muted small">Aucune dépendance.</p>}
          {R.edit && <div className="prj-inline"><Select list={tasks.filter(x => x.id !== t.id && !before.some(d => d.depend_de_id === x.id)).map(x => [String(x.id), x.reference + " · " + x.titre])} value={dep} onChange={x => setDep(x || "")} empty="Doit attendre la tâche…" />
            <Select list={[["FS", "Fin → début"], ["SS", "Début → début"], ["FF", "Fin → fin"], ["SF", "Début → fin"]]} value={depType} onChange={setDepType} />
            <button type="button" className="prj-btn" disabled={!dep} onClick={() => run(() => api("/api/projets/taches/" + t.id + "/dependances", { method: "POST", body: J({ depend_de_id: Number(dep), type_lien: depType }) })).then(() => setDep(""))}><Plus /> Ajouter</button></div>}</div>
        <div className="prj-textBlock"><h4><MessagesSquare /> Commentaires</h4>
          {!comments ? <div className="prj-skel" /> : !comments.length ? <p className="prj-muted small">Aucun commentaire.</p> : <ul className="prj-comments">{comments.map(c => <li key={c.id}><Avatar name={c.auteur} size={26} /><div><strong>{c.auteur}</strong><small>{new Date(c.created_at).toLocaleString(uiLocale(), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Algiers" })}</small><p data-i18n-skip="">{c.texte}</p></div></li>)}</ul>}
          {R.create && <form className="prj-inline" onSubmit={async e => { e.preventDefault(); if (!text.trim()) return; try { await api("/api/projets/" + p.id + "/commentaires", { method: "POST", body: J({ cible_type: "tache", cible_id: t.id, texte: text.trim() }) }); setText(""); loadComments(); } catch (err) { setError(err.message); } }}>
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Ajouter un commentaire" maxLength={4000} aria-label="Commentaire" /><button type="submit" className="prj-btn go" disabled={!text.trim()}><Send /></button></form>}</div>
      </div>
    </aside>
  </div>;
}

function Team({ api, ctx, p, membres, tasks, people, today, R, onChanged }) {
  const [list, setList] = useState(membres), [add, setAdd] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => setList(membres), [membres]);
  const dirty = JSON.stringify(list) !== JSON.stringify(membres);
  const stats = id => { const mine = tasks.filter(t => t.responsable_id === id); const open = mine.filter(t => !DONE_TASK.has(t.statut));
    return { total: mine.length, open: open.length, late: open.filter(t => taskOverdue(t, today)).length, done: mine.filter(t => t.statut === "terminee").length, hours: open.reduce((s, t) => s + Number(t.duree_estimee_h || 0), 0) }; };
  const others = [...new Set(tasks.map(t => t.responsable_id).filter(id => id && !list.some(m => m.effectif_id === id)))];
  const save = async () => { setBusy(true); setError(""); try { await api("/api/projets/" + p.id + "/membres", { method: "PUT", body: J({ membres: list }) }); onChanged(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <section className="prj-card"><header><h3><Users /> Équipe et responsabilités</h3>
    {R.edit && <div className="prj-actions"><PersonSelect people={ctx.people.filter(x => !list.some(m => m.effectif_id === x.id))} value={add} onChange={x => setAdd(x || "")} placeholder="Ajouter une personne…" />
      <button type="button" className="prj-btn" disabled={!add} onClick={() => { setList([...list, { effectif_id: add, role_projet: null, charge_pct: null }]); setAdd(""); }}><Plus /> Ajouter</button>
      <button type="button" className="prj-btn go" disabled={!dirty || busy} onClick={save}>{busy ? "Enregistrement…" : "Enregistrer l'équipe"}</button></div>}</header>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {!list.length ? <Empty icon={Users} title="Aucun membre">Ajoutez les personnes de l'Effectif qui participent au projet.</Empty> :
      <div className="prj-tableWrap"><table className="prj-table"><thead><tr><th>Personne</th><th>Rôle dans le projet</th><th className="num">Charge %</th><th className="num">Tâches</th><th className="num">Ouvertes</th><th className="num">En retard</th><th className="num">Terminées</th><th className="num">Heures restantes</th>{R.edit && <th className="act" />}</tr></thead>
        <tbody>{list.map((m, i) => { const per = people.get(m.effectif_id), s = stats(m.effectif_id);
          return <tr key={m.effectif_id}><td><span className="prj-person"><Avatar name={per?.nom || "?"} /><span><strong>{per?.nom || "Personne inactive"}</strong><small>{per?.fonction}{m.effectif_id === p.chef_projet_id ? " · Chef de projet" : ""}</small></span></span></td>
            <td>{R.edit ? <input className="prj-cellInput" value={tr(m.role_projet || "")} maxLength={200} placeholder="Ex. Responsable électrique" onChange={e => setList(list.map((x, j) => j === i ? { ...x, role_projet: fromUi(e.target.value, ["Chef de projet"]) } : x))} /> : m.role_projet || "—"}</td>
            <td className="num">{R.edit ? <input className="prj-cellInput num" type="number" min="0" max="100" value={m.charge_pct ?? ""} onChange={e => setList(list.map((x, j) => j === i ? { ...x, charge_pct: e.target.value } : x))} /> : m.charge_pct ?? "—"}</td>
            <td className="num">{s.total}</td><td className="num">{s.open}</td><td className={"num" + (s.late ? " bad" : "")}>{s.late}</td><td className="num">{s.done}</td><td className="num">{Math.round(s.hours)} h</td>
            {R.edit && <td className="act"><button type="button" className="prj-icon danger" aria-label="Retirer" onClick={() => setList(list.filter((_, j) => j !== i))}><X /></button></td>}</tr>; })}</tbody></table></div>}
    {others.length > 0 && <p className="prj-hint">Responsables de tâches hors équipe : {others.map(id => personLabel(people, id)).join(", ")}.</p>}
  </section>;
}

// ---------- Rapports imprimables (PDF via l'impression du navigateur) ----------
const REPORTS = [["avancement", "Avancement du projet"], ["mensuel", "Rapport mensuel"], ["budget", "Rapport budgétaire"], ["retards", "Rapport des retards"], ["taches", "Réalisation des tâches"], ["risques", "Rapport des risques"], ["cloture", "Rapport de clôture"]];
function ReportDialog({ api, p, kpi, tasks, jalons, people, today, ctx, onClose }) {
  const [type, setType] = useState("avancement"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [month, setMonth] = useState(today.slice(0, 7));
  const go = async () => {
    setBusy(true); setError("");
    const w = window.open("", "_blank");
    if (!w) { setBusy(false); return setError("Fenêtre bloquée par le navigateur : autorisez les fenêtres pour imprimer le rapport."); }
    w.document.write("<p style='font-family:sans-serif;padding:24px'>" + tr("Préparation du rapport…") + "</p>");
    try {
      const need = s => ["budget", "mensuel", "cloture"].includes(type) && s === "depenses" || ["risques", "cloture", "mensuel"].includes(type) && (s === "risques" || s === "problemes") || type === "cloture" && s === "checklist";
      const get = s => need(s) ? api("/api/projets/" + p.id + "/" + s) : Promise.resolve([]);
      const [depenses, risques, problemes, checklist, societe] = await Promise.all(["depenses", "risques", "problemes", "checklist"].map(get).concat([api("/api/societe").catch(() => null)]));
      w.document.open(); w.document.write(buildReport({ type, p, kpi, tasks, jalons, people, today, month, depenses, risques, problemes, checklist, societe, ctx })); w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 400);
      onClose();
    } catch (e) { w.close(); setError(e.message); } finally { setBusy(false); }
  };
  return <Modal title="Rapport du projet" subtitle="Le rapport s'ouvre dans un nouvel onglet : choisissez « Enregistrer au format PDF » dans la fenêtre d'impression." icon={Printer} size="sm" onClose={onClose}
    footer={<><button type="button" className="prj-btn" onClick={onClose}>Annuler</button><button type="button" className="prj-btn go" disabled={busy} onClick={go}><Printer /> Générer</button></>}>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    <div className="prj-form"><fieldset><Field label="Type de rapport" wide><Select list={REPORTS} value={type} onChange={setType} /></Field>
      {type === "mensuel" && <Field label="Mois" wide><input type="month" value={month} onChange={e => setMonth(e.target.value)} /></Field>}</fieldset></div>
  </Modal>;
}
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function buildReport({ type, p, kpi, tasks, jalons, people, today, month, depenses, risques, problemes, checklist, societe, ctx }) {
  const L = text => esc(tr(text)), en = uiLang() === "en"; // libellés du rapport dans la langue affichée
  const name = id => L(personLabel(people, id));
  const table = (head, rows) => rows.length ? `<table><thead><tr>${head.map(h => `<th>${L(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p class="muted">${L("Aucun élément.")}</p>`;
  const kpis = `<div class="kpis">${[["Avancement réel", pct(kpi.actual)], ["Avancement planifié", pct(kpi.planned)], ["SPI", kpi.spi == null ? "—" : decimal(kpi.spi)], ["CPI", kpi.cpi == null ? "—" : decimal(kpi.cpi)], ["Budget (BAC)", money(kpi.bac || null)], ["Coût réel (AC)", money(kpi.ac)], ["Utilisation budget", pct(kpi.budgetUse)], ["Tâches en retard", kpi.overdue + " / " + kpi.openTasks]].map(([l, v]) => `<div><small>${L(l)}</small><b>${esc(v)}</b></div>`).join("")}</div>`;
  const taskRows = list => list.map(t => [esc(t.reference), esc(t.titre), name(t.responsable_id), esc(fmtDay(t.debut)), `<span class="${taskOverdue(t, today) ? "late" : ""}">${esc(fmtDay(t.echeance))}</span>`, L(labelOf(TASK_STATUSES, t.statut)), Math.round(t.avancement) + " %"]);
  const colon = en ? ": " : " : ";
  const TH = ["Réf.", "Tâche", "Responsable", "Début", "Échéance", "Statut", "Avanc."];
  const ms = table(["Jalon", "Prévu", "Réel", "Statut"], jalons.map(j => [esc(j.nom), esc(fmtDay(j.date_prevue)), esc(fmtDay(j.date_reelle)), L(labelOf(MILESTONE_STATUSES, j.statut))]));
  const real = depenses.filter(d => !["annule", "prevu"].includes(d.statut));
  const budget = `<h2>${L("Budget")}</h2>${table(["Catégorie", "Montant"], EXPENSE_CATEGORIES.map(([k, l]) => [L(l), esc(money(real.filter(d => d.categorie === k).reduce((s, d) => s + Number(d.montant || 0), 0)))]))}
    ${table(["Date", "Catégorie", "Libellé", "DA / BC", "Statut", "Montant"], depenses.filter(d => type !== "mensuel" || String(d.date_depense).slice(0, 7) === month).map(d => [esc(fmtDay(d.date_depense)), L(labelOf(EXPENSE_CATEGORIES, d.categorie)), esc(d.libelle), esc([d.num_da && tr("DA") + " " + d.num_da, d.num_bc && tr("BC") + " " + d.num_bc].filter(Boolean).join(" · ")), L(labelOf(EXPENSE_STATUSES, d.statut)), esc(money(d.montant))]))}`;
  const risk = `<h2>${L("Risques")}</h2>${table(["Réf.", "Risque", "P×I", "Niveau", "Plan d'atténuation", "Responsable", "Statut"], risques.map(r => { const [l, s] = riskLevel(r.probabilite, r.impact); return [esc(r.reference), esc(r.description), r.probabilite + "×" + r.impact + " = " + s, L(RISK_LEVELS[l][0]), esc(r.plan_mitigation), name(r.responsable_id), L(labelOf(RISK_STATUSES, r.statut))]; }))}
    <h2>${L("Problèmes")}</h2>${table(["Problème", "Gravité", "Responsable", "Date cible", "Statut"], problemes.map(i => [esc(i.titre), L(labelOf(PRIORITIES, i.gravite)), name(i.responsable_id), esc(fmtDay(i.date_cible)), L(labelOf(ISSUE_STATUSES, i.statut))]))}`;
  let body = "";
  if (type === "avancement") body = kpis + `<h2>${L("Jalons")}</h2>${ms}<h2>${L("Tâches")}</h2>${table(TH, taskRows(tasks))}`;
  else if (type === "mensuel") { const inM = d => String(d || "").slice(0, 7) === month;
    body = kpis + `<h2>${L("Tâches terminées en")} ${esc(month)}</h2>${table(TH, taskRows(tasks.filter(t => t.statut === "terminee" && inM(t.terminee_le))))}<h2>${L("Tâches à échéance en")} ${esc(month)}</h2>${table(TH, taskRows(tasks.filter(t => inM(t.echeance))))}<h2>${L("Jalons")}</h2>${ms}${budget}${risk}`; }
  else if (type === "budget") body = kpis + `<p>${L("Valeur acquise (EV)")}${colon}<b>${esc(money(kpi.ev))}</b> · ${L("Écart de coût (CV)")}${colon}<b>${esc(kpi.cv == null ? "—" : money(kpi.cv))}</b> · ${L("Écart de délai (SV)")}${colon}<b>${esc(kpi.sv == null ? "—" : money(kpi.sv))}</b></p>` + budget;
  else if (type === "retards") { const late = tasks.filter(t => taskOverdue(t, today)); body = kpis + `<h2>${L("Tâches en retard")} (${late.length})</h2>${table([...TH, "Jours de retard"], late.map(t => [...taskRows([t])[0], String(Math.round((new Date(today) - new Date(t.echeance)) / 864e5))]))}<h2>${L("Jalons dépassés")}</h2>${table(["Jalon", "Prévu", "Statut"], jalons.filter(j => !["atteint", "annule"].includes(j.statut) && j.date_prevue < today).map(j => [esc(j.nom), esc(fmtDay(j.date_prevue)), L(labelOf(MILESTONE_STATUSES, j.statut))]))}`; }
  else if (type === "taches") { body = kpis + TASK_STATUSES.map(([k, l]) => { const list = tasks.filter(t => t.statut === k); return list.length ? `<h2>${L(l)} (${list.length})</h2>${table(TH, taskRows(list))}` : ""; }).join(""); }
  else if (type === "risques") body = risk;
  else body = kpis + `<h2>${L("Évaluation finale")}</h2><p>${L("Note")}${colon}<b>${esc(p.note_finale ?? "—")}/5</b></p><p>${(p.evaluation_finale ? esc(p.evaluation_finale) : L("Non renseignée.")).replace(/\n/g, "<br>")}</p><h2>${L("Réception")}</h2>${table(["Point de contrôle", "Fait", "Réserve"], checklist.map(c => [L(c.libelle), L(c.fait ? "Oui" : "Non"), c.reserve ? L(c.reserve_levee ? "Levée" : "Ouverte") : "—"]))}<h2>${L("Jalons")}</h2>${ms}${budget}${risk}`;
  const title = tr(REPORTS.find(r => r[0] === type)[1]) + (type === "mensuel" ? " · " + month : "");
  const logo = societe?.logo ? `<img src="${esc(societe.logo)}" alt="">` : "";
  return `<!doctype html><html lang="${en ? "en" : "fr"}"><head><meta charset="utf-8"><title>${esc(p.reference)} · ${esc(title)}</title><style>
    @page{size:A4;margin:14mm} *{box-sizing:border-box} body{font:11px/1.45 "Segoe UI",Roboto,Arial,sans-serif;color:#172033;margin:0}
    header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #245b9e;padding-bottom:10px;margin-bottom:14px} header img{max-height:44px}
    h1{font-size:18px;margin:0;color:#17263c} h2{font-size:13px;margin:18px 0 6px;color:#245b9e;border-bottom:1px solid #dfe5ee;padding-bottom:3px} .muted{color:#6b778c}
    .meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px;margin:8px 0 12px} .meta div small{display:block;color:#6b778c;font-size:9.5px;text-transform:uppercase;letter-spacing:.4px}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0} .kpis div{border:1px solid #dfe5ee;border-radius:6px;padding:6px 8px} .kpis small{display:block;color:#6b778c;font-size:9.5px} .kpis b{font-size:14px}
    table{width:100%;border-collapse:collapse;margin:4px 0 8px} th,td{border:1px solid #dfe5ee;padding:4px 6px;text-align:left;vertical-align:top} th{background:#f1f4f9;font-size:10px} tr{page-break-inside:avoid} .late{color:#c62828;font-weight:700}
    footer{margin-top:18px;font-size:9.5px;color:#6b778c;border-top:1px solid #dfe5ee;padding-top:6px;display:flex;justify-content:space-between}</style></head><body>
    <header><div><div class="muted">${esc(societe?.nom || "SOPHAL APEX")} · ${L("Gestion de projets")}</div><h1>${esc(title)}</h1></div>${logo}</header>
    <div class="meta"><div><small>${L("Projet")}</small><b>${esc(p.reference)}</b> · ${esc(p.titre)}</div><div><small>${L("Chef de projet")}</small>${name(p.chef_projet_id)}</div><div><small>${L("Statut / étape")}</small>${L(labelOf(PROJECT_STATUSES, p.statut))} · ${L(ctx.stages.find(s => s[0] === p.etape)?.[1] || p.etape)}</div>
      <div><small>${L("Catégorie")}</small>${L(labelOf(PROJECT_CATEGORIES, p.categorie))}</div><div><small>${L("Planning")}</small>${esc(fmtDay(p.debut_prevu))} → ${esc(fmtDay(p.fin_prevue))}</div><div><small>${L("Édité le")}</small>${esc(fmtDay(today))}</div></div>
    ${body}<footer><span>SOPHAL APEX · Engineering Management System</span><span>${esc(p.reference)} · ${esc(title)}</span></footer></body></html>`;
}
