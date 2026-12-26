// Onglets « liste » d'un projet : jalons, budget, ressources, risques (+ matrice), problèmes, réunions,
// réception / clôture, documents et historique. Chaque onglet charge ses données à son ouverture.
import { Paged } from "../table/Pager.jsx";
import { compressImage } from "../compressImage.js";
import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, AlertTriangle, CheckCircle2, Upload, Download, Eye, Link2, FileText, History, Search, PackageOpen, ShieldCheck, Layers } from "lucide-react";
import { PROJECT_CATEGORIES, PROJECT_STATUSES, TASK_STATUSES, MILESTONE_STATUSES, EXPENSE_CATEGORIES, EXPENSE_STATUSES, RESOURCE_TYPES, RISK_STATUSES, RISK_CATEGORIES, ISSUE_STATUSES, ISSUE_TYPES, PRIORITIES, DOC_CATEGORIES,
  RISK_LEVELS, riskLevel, labelOf, money, fmtDay } from "./projectModel.js";
import { tr, fromUi, uiLocale } from "./projectI18n.js";
import { Badge, Modal, Field, PersonSelect, Select, personLabel, Empty, useConfirm, J, useDebounced, Avatar } from "./ui.jsx";

// ---------- Section générique ----------
export function RecordSection({ api, ctx, project, people, section, title, icon: Icon, columns, fields, defaults = {}, summary, extraActions, rowActions, onChanged, emptyText, sort, topContent, canCreate = ctx.rights.create, canEdit = ctx.rights.edit }) {
  const [rows, setRows] = useState(null), [error, setError] = useState(""), [form, setForm] = useState(null);
  const [confirmNode, ask] = useConfirm();
  const load = () => api("/api/projets/" + project.id + "/" + section).then(r => { setRows(sort ? [...r].sort(sort) : r); setError(""); }).catch(e => setError(e.message));
  useEffect(() => { load(); }, [project.id, section]);
  const saved = () => { setForm(null); load(); onChanged?.(); };
  const remove = async row => {
    if (!(await ask("Supprimer « " + (row.nom || row.libelle || row.titre || row.reference || row.description || "cet élément") + " » ? Cette action est définitive.", { confirm: "Supprimer" }))) return;
    try { await api("/api/projets/" + project.id + "/" + section + "/" + row.id, { method: "DELETE" }); load(); onChanged?.(); } catch (e) { setError(e.message); }
  };
  return <section className="prj-card">
    <header><h3><Icon /> {title}{rows && <span className="prj-count">{rows.length}</span>}</h3>
      <div className="prj-actions">{extraActions?.({ reload: load, rows })}{canCreate && fields && <button type="button" className="prj-btn go" onClick={() => setForm({ ...defaults })}><Plus /> Ajouter</button>}</div></header>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {topContent?.(rows || [])}
    {rows && summary && rows.length > 0 && summary(rows)}
    {!rows ? <div className="prj-skel" /> : !rows.length ? <Empty icon={Icon} title={emptyText || "Rien pour l'instant"} /> :
      <Paged rows={rows}>{pageRows=><div className="prj-tableWrap"><table className="prj-table"><thead><tr>{columns.map(c => <th key={c.key} className={c.num ? "num" : ""} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}{(canEdit || rowActions) && <th className="act" />}</tr></thead>
        <tbody>{pageRows.map(r => <tr key={r.id} className={r._late ? "late" : ""}>{columns.map(c => <td key={c.key} className={c.num ? "num" : ""} data-label={c.label}>{c.render ? c.render(r, load) : r[c.key] ?? "—"}</td>)}
          {(canEdit || rowActions) && <td className="act">{rowActions?.(r, load)}{canEdit && fields && <button type="button" className="prj-icon" onClick={() => setForm(r)} aria-label="Modifier"><Pencil /></button>}
            {canEdit && <button type="button" className="prj-icon danger" onClick={() => remove(r)} aria-label="Supprimer"><Trash2 /></button>}</td>}</tr>)}</tbody></table></div>}</Paged>}
    {form && <RecordForm api={api} ctx={ctx} project={project} section={section} title={title} fields={fields} row={form} onClose={() => setForm(null)} onSaved={saved} />}
    {confirmNode}
  </section>;
}

function RecordForm({ api, ctx, project, section, title, fields, row, onClose, onSaved }) {
  const isEdit = !!row.id;
  const [v, setV] = useState(() => { const o = { ...row }; for (const f of fields) if (f.type === "datetime" && o[f.key]) o[f.key] = toLocalInput(o[f.key]); return o; });
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const set = (k, x) => setV(p => ({ ...p, [k]: x }));
  const submit = async e => {
    e.preventDefault(); setError("");
    for (const f of fields) if (f.required && (v[f.key] == null || v[f.key] === "")) return setError("Champ obligatoire : " + f.label + ".");
    const body = {};
    for (const f of fields) {
      let x = v[f.key]; if (f.type === "datetime" && x) x = new Date(x).toISOString();
      if (isEdit ? JSON.stringify(x ?? null) !== JSON.stringify(f.type === "datetime" && row[f.key] ? new Date(row[f.key]).toISOString() : row[f.key] ?? null) : x != null && x !== "") body[f.key] = x === "" ? null : x;
    }
    if (isEdit && !Object.keys(body).length) return onClose();
    setBusy(true);
    try { await api("/api/projets/" + project.id + "/" + section + (isEdit ? "/" + row.id : ""), { method: isEdit ? "PATCH" : "POST", body: J(body) }); onSaved(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <Modal title={(isEdit ? "Modifier · " : "Ajouter · ") + title} size={fields.length > 6 ? "lg" : "md"} onClose={onClose}
    footer={<><button type="button" className="prj-btn" onClick={onClose}>Annuler</button><button type="submit" form="prj-rec-form" className="prj-btn go" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button></>}>
    <form id="prj-rec-form" className="prj-form" onSubmit={submit}>{error && <div className="prj-alert wide"><AlertTriangle />{error}</div>}
      <fieldset>{fields.map(f => <Field key={f.key} label={f.label} required={f.required} wide={f.wide || f.type === "textarea" || f.type === "people"} hint={f.hint}>{input(f, v[f.key], x => set(f.key, x), ctx)}</Field>)}</fieldset></form>
  </Modal>;
}
const toLocalInput = iso => { const d = new Date(iso); const p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); };
function input(f, value, onChange, ctx) {
  const val = value ?? "";
  switch (f.type) {
    case "textarea": return <textarea rows={f.rows || 3} value={val} onChange={e => onChange(e.target.value)} />;
    case "date": return <input type="date" value={String(val).slice(0, 10)} onChange={e => onChange(e.target.value)} />;
    case "datetime": return <input type="datetime-local" value={val} onChange={e => onChange(e.target.value)} />;
    case "number": case "money": return <input type="number" min="0" step={f.type === "money" ? "0.01" : "any"} inputMode="decimal" value={val} onChange={e => onChange(e.target.value)} />;
    case "select": return <Select list={f.list} value={value} onChange={onChange} empty={f.required ? undefined : "—"} />;
    case "scale": return <div className="prj-scale">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} className={Number(value) === n ? "active" : ""} onClick={() => onChange(n)}>{n}</button>)}<small>{f.scaleHint?.[Number(value) - 1] || ""}</small></div>;
    case "person": return <PersonSelect people={ctx.people} value={value} onChange={onChange} />;
    case "people": return <select multiple size={6} value={value || []} onChange={e => onChange([...e.target.selectedOptions].map(o => o.value))}>{ctx.people.map(p => <option key={p.id} value={p.id}>{p.nom}{p.fonction ? " — " : ""}{p.fonction}</option>)}</select>;
    case "bool": return <label className="prj-check"><input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} /> {f.checkLabel || "Oui"}</label>;
    case "list": return <><input list={"dl-" + f.key} value={tr(val)} onChange={e => onChange(fromUi(e.target.value, f.options))} maxLength={200} /><datalist id={"dl-" + f.key}>{f.options.map(o => <option key={o} value={tr(o)} />)}</datalist></>;
    default: return <input value={val} onChange={e => onChange(e.target.value)} maxLength={f.max || 200} />;
  }
}

// ---------- Jalons ----------
export function Milestones({ api, ctx, project, people, today, onChanged }) {
  return <RecordSection api={api} ctx={ctx} project={project} people={people} section="jalons" title="Jalons" icon={Layers} onChanged={onChanged} emptyText="Aucun jalon. Ajoutez les étapes clés : commande, livraison, mise en service, réception…"
    defaults={{ statut: "a_venir" }} sort={(a, b) => String(a.date_prevue).localeCompare(String(b.date_prevue))}
    columns={[{ key: "nom", label: "Jalon", render: r => <><strong data-i18n-skip="">◆ {r.nom}</strong>{r.description && <small className="prj-sub" data-i18n-skip="">{r.description}</small>}</> },
      { key: "date_prevue", label: "Date prévue", render: r => <span className={!["atteint", "annule"].includes(r.statut) && r.date_prevue < today ? "prj-late" : ""}>{fmtDay(r.date_prevue)}</span> },
      { key: "date_reelle", label: "Date réelle", render: r => fmtDay(r.date_reelle) },
      { key: "responsable_id", label: "Responsable", render: r => personLabel(people, r.responsable_id) },
      { key: "statut", label: "Statut", render: r => <>{!["atteint", "annule"].includes(r.statut) && r.date_prevue < today ? <Badge tone="bad">Dépassé</Badge> : <Badge list={MILESTONE_STATUSES} value={r.statut} />}</> },
      { key: "valide", label: "Validation", render: r => r.valide_par ? <span className="prj-ok"><CheckCircle2 /> {r.valide_par}<small className="prj-sub">{fmtDay(r.valide_le)}</small></span> : "—" }]}
    rowActions={(r, reload) => ctx.rights.edit && !r.valide_par && r.statut !== "annule" && <button type="button" className="prj-icon ok" title="Valider le jalon (atteint)" aria-label="Valider le jalon"
      onClick={() => api("/api/projets/" + project.id + "/jalons/" + r.id + "/valider", { method: "POST", body: J({}) }).then(() => { reload(); onChanged?.(); })}><CheckCircle2 /></button>}
    fields={[{ key: "nom", label: "Nom", required: true, wide: true }, { key: "date_prevue", label: "Date prévue", type: "date", required: true }, { key: "date_reelle", label: "Date réelle", type: "date" },
      { key: "responsable_id", label: "Responsable", type: "person" }, { key: "statut", label: "Statut", type: "select", list: MILESTONE_STATUSES, required: true },
      { key: "description", label: "Description", type: "textarea" }, { key: "commentaire", label: "Commentaires", type: "textarea" }]} />;
}

// ---------- Budget ----------
export function Budget({ api, ctx, project, people, onChanged }) {
  const [importing, setImporting] = useState(false);
  const bac = Number(project.budget_approuve) || Number(project.budget_estime) || 0;
  return <>
    <RecordSection api={api} ctx={ctx} project={project} people={people} section="depenses" title="Budget et dépenses" icon={PackageOpen} onChanged={onChanged} emptyText="Aucune dépense saisie."
      defaults={{ categorie: "pieces", statut: "engage", date_depense: new Date().toISOString().slice(0, 10) }}
      extraActions={({ reload }) => ctx.rights.create && ctx.rights.costs && <button type="button" className="prj-btn" onClick={() => setImporting({ reload })}><PackageOpen /> Reprendre du stock</button>}
      topContent={rows => <BudgetSummary project={project} rows={rows} bac={bac} />}
      columns={[{ key: "date_depense", label: "Date", render: r => fmtDay(r.date_depense) }, { key: "categorie", label: "Catégorie", render: r => labelOf(EXPENSE_CATEGORIES, r.categorie) },
        { key: "libelle", label: "Libellé", render: r => <><strong data-i18n-skip="">{r.libelle}</strong>{r.fournisseur && <small className="prj-sub">{r.fournisseur}</small>}{r.stk_mouvement_id && <small className="prj-sub">Lié au stock</small>}</> },
        { key: "num", label: "DA / BC", render: r => [r.num_da && tr("DA") + " " + r.num_da, r.num_bc && tr("BC") + " " + r.num_bc].filter(Boolean).join(" · ") || "—" },
        { key: "statut", label: "Statut", render: r => <Badge list={EXPENSE_STATUSES} value={r.statut} /> }, { key: "montant", label: "Montant", num: true, render: r => money(r.montant) }]}
      fields={[{ key: "categorie", label: "Catégorie", type: "select", list: EXPENSE_CATEGORIES, required: true }, { key: "statut", label: "Statut", type: "select", list: EXPENSE_STATUSES, required: true, hint: "« Prévu » et « Annulé » ne comptent pas dans le coût réel." },
        { key: "libelle", label: "Libellé", required: true, wide: true }, { key: "montant", label: "Montant (DA)", type: "money", required: true }, { key: "date_depense", label: "Date", type: "date" },
        { key: "num_da", label: "N° demande d'achat (DA)" }, { key: "num_bc", label: "N° bon de commande (BC)" }, { key: "fournisseur", label: "Fournisseur / prestataire" }, { key: "commentaire", label: "Commentaire", type: "textarea" }]} />
    {importing && <StockImport api={api} project={project} onClose={() => setImporting(false)} onDone={() => { importing.reload(); setImporting(false); onChanged?.(); }} />}
  </>;
}
function BudgetSummary({ project, rows, bac }) {
  const real = rows.filter(r => !["annule", "prevu"].includes(r.statut)), ac = real.reduce((s, r) => s + Number(r.montant || 0), 0);
  const planned = rows.filter(r => r.statut === "prevu").reduce((s, r) => s + Number(r.montant || 0), 0);
  const byCat = EXPENSE_CATEGORIES.map(([k, l]) => [l, real.filter(r => r.categorie === k).reduce((s, r) => s + Number(r.montant || 0), 0)]);
  const use = bac ? ac / bac * 100 : null;
  return <div className="prj-budget">
    <div className="prj-mini"><small>Budget estimé</small><strong>{money(project.budget_estime)}</strong></div>
    <div className="prj-mini"><small>Budget approuvé</small><strong>{money(project.budget_approuve)}</strong></div>
    <div className="prj-mini"><small>Dépenses réelles</small><strong>{money(ac)}</strong>{planned > 0 && <em>+ {money(planned)} prévus</em>}</div>
    <div className={"prj-mini " + (bac && ac > bac ? "bad" : "ok")}><small>Reste</small><strong>{bac ? money(bac - ac) : "—"}</strong><em>{use == null ? "Budget non défini" : "Écart " + money(bac - ac) + " · " + Math.round(use) + " % utilisé"}</em></div>
    <div className="prj-catBars">{byCat.map(([l, v]) => <div key={l}><span>{l}</span><i><b style={{ width: (ac ? v / ac * 100 : 0) + "%" }} /></i><em>{money(v)}</em></div>)}</div>
  </div>;
}
function StockImport({ api, project, onClose, onDone }) {
  const [rows, setRows] = useState(null), [sel, setSel] = useState([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { api("/api/projets/" + project.id + "/stock-sorties").then(setRows).catch(e => setError(e.message)); }, []);
  const total = (rows || []).filter(r => sel.includes(r.id)).reduce((s, r) => s + r.montant, 0);
  const go = async () => { setBusy(true); try { await api("/api/projets/" + project.id + "/stock-sorties", { method: "POST", body: J({ ids: sel }) }); onDone(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <Modal title="Reprendre des coûts de pièces du Stock" subtitle="Sorties valorisées des 12 derniers mois, pas encore comptées dans un projet." size="lg" onClose={onClose}
    footer={<><span className="prj-muted">{sel.length} sortie(s) · {money(total)}</span><button type="button" className="prj-btn" onClick={onClose}>Annuler</button><button type="button" className="prj-btn go" disabled={!sel.length || busy} onClick={go}>Ajouter au budget</button></>}>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {!rows ? <div className="prj-skel" /> : !rows.length ? <Empty title="Aucune sortie de stock valorisée disponible" /> : <Paged rows={rows}>{pageRows=><div className="prj-tableWrap"><table className="prj-table"><thead><tr><th /><th>Date</th><th>Pièce</th><th>Machine / WO</th><th className="num">Qté</th><th className="num">Montant</th></tr></thead>
      <tbody>{pageRows.map(r => <tr key={r.id} onClick={() => setSel(s => s.includes(r.id) ? s.filter(x => x !== r.id) : [...s, r.id])}><td><input type="checkbox" checked={sel.includes(r.id)} readOnly aria-label="Sélectionner" /></td><td>{fmtDay(r.date)}</td><td>{r.piece}</td><td>{[r.machine, r.wo && "WO " + r.wo].filter(Boolean).join(" · ") || "—"}</td><td className="num">{r.quantite}</td><td className="num">{money(r.montant)}</td></tr>)}</tbody></table></div>}</Paged>}
  </Modal>;
}

// ---------- Ressources ----------
export function Resources({ api, ctx, project, people, onChanged }) {
  return <RecordSection api={api} ctx={ctx} project={project} people={people} section="ressources" title="Ressources" icon={Layers} onChanged={onChanged} emptyText="Aucune ressource. Ajoutez équipements, outils, pièces, matériaux, sous-traitants ou personnes."
    defaults={{ type_ressource: "equipement" }}
    columns={[{ key: "type_ressource", label: "Type", render: r => <Badge tone="info">{labelOf(RESOURCE_TYPES, r.type_ressource)}</Badge> }, { key: "libelle", label: "Ressource", render: r => <><strong data-i18n-skip="">{r.libelle}</strong>{r.machine_tag && <small className="prj-sub">Machine {r.machine_tag}</small>}{r.effectif_id && <small className="prj-sub">{personLabel(people, r.effectif_id)}</small>}</> },
      { key: "quantite", label: "Quantité", render: r => r.quantite != null ? r.quantite + " " + (r.unite_mesure || "") : "—" }, { key: "periode", label: "Période", render: r => r.debut || r.fin ? fmtDay(r.debut) + " → " + fmtDay(r.fin) : "—" },
      { key: "cout_estime", label: "Coût estimé", num: true, render: r => money(r.cout_estime) }]}
    fields={[{ key: "type_ressource", label: "Type", type: "select", list: RESOURCE_TYPES, required: true }, { key: "libelle", label: "Désignation", required: true },
      { key: "machine_tag", label: "TAG machine (référentiel Machines)", hint: "Pour un équipement existant." }, { key: "effectif_id", label: "Personne (Effectif)", type: "person" },
      { key: "quantite", label: "Quantité", type: "number" }, { key: "unite_mesure", label: "Unité" }, { key: "debut", label: "Début", type: "date" }, { key: "fin", label: "Fin", type: "date" },
      { key: "cout_estime", label: "Coût estimé (DA)", type: "money" }, { key: "commentaire", label: "Commentaire", type: "textarea" }]} />;
}

// ---------- Risques et matrice ----------
const PROB = ["Rare", "Peu probable", "Possible", "Probable", "Quasi certain"], IMPACT = ["Négligeable", "Mineur", "Modéré", "Majeur", "Critique"];
export function Risks({ api, ctx, project, people, onChanged }) {
  const [focus, setFocus] = useState(null);
  return <RecordSection api={api} ctx={ctx} project={project} people={people} section="risques" title="Risques" icon={ShieldCheck} onChanged={onChanged} emptyText="Aucun risque identifié."
    defaults={{ probabilite: 3, impact: 3, statut: "ouvert" }}
    topContent={rows => rows.length > 0 && <RiskMatrix rows={rows} focus={focus} setFocus={setFocus} />}
    columns={[{ key: "reference", label: "Réf.", render: r => <span className="mono">{r.reference}</span> }, { key: "description", label: "Risque", render: r => <><strong data-i18n-skip="">{r.description}</strong>{r.categorie && <small className="prj-sub">{r.categorie}</small>}</> },
      { key: "score", label: "P × I", render: r => { const [lvl, s] = riskLevel(r.probabilite, r.impact); return <Badge tone={RISK_LEVELS[lvl][1]}>{r.probabilite}×{r.impact} = {s} · {RISK_LEVELS[lvl][0]}</Badge>; } },
      { key: "plan_mitigation", label: "Plan d'atténuation", render: r => <span data-i18n-skip="">{r.plan_mitigation || "—"}</span> }, { key: "responsable_id", label: "Responsable", render: r => personLabel(people, r.responsable_id) },
      { key: "date_cible", label: "Échéance", render: r => fmtDay(r.date_cible) }, { key: "statut", label: "Statut", render: r => <Badge list={RISK_STATUSES} value={r.statut} /> }]}
    fields={[{ key: "description", label: "Description", type: "textarea", required: true }, { key: "categorie", label: "Catégorie", type: "list", options: RISK_CATEGORIES },
      { key: "probabilite", label: "Probabilité (1 à 5)", type: "scale", required: true, scaleHint: PROB }, { key: "impact", label: "Impact (1 à 5)", type: "scale", required: true, scaleHint: IMPACT },
      { key: "plan_mitigation", label: "Plan d'atténuation", type: "textarea" }, { key: "responsable_id", label: "Responsable", type: "person" }, { key: "date_cible", label: "Date cible de résolution", type: "date" },
      { key: "statut", label: "Statut", type: "select", list: RISK_STATUSES, required: true }]} />;
}
function RiskMatrix({ rows, focus, setFocus }) {
  const open = rows.filter(r => r.statut !== "clos");
  return <div className="prj-matrixWrap"><div className="prj-matrix" role="grid" aria-label="Matrice des risques ouverts (probabilité × impact)">
    <span className="axis y">Probabilité</span>
    {[5, 4, 3, 2, 1].map(p => <React.Fragment key={p}><span className="lab">{p} · {PROB[p - 1]}</span>
      {[1, 2, 3, 4, 5].map(i => { const [lvl] = riskLevel(p, i), cell = open.filter(r => r.probabilite === p && r.impact === i);
        return <button type="button" key={i} className={"cell " + lvl + (focus === p + ":" + i ? " focus" : "")} onClick={() => setFocus(focus === p + ":" + i ? null : p + ":" + i)} title={cell.map(r => r.reference + " " + r.description).join("\n")}>
          {cell.length ? cell.map(r => <em key={r.id}>{r.reference}</em>) : null}</button>; })}</React.Fragment>)}
    <span /><>{[1, 2, 3, 4, 5].map(i => <span key={i} className="lab x">{i} · {IMPACT[i - 1]}</span>)}</><span className="axis x">Impact</span>
  </div>
    <div className="prj-matrixLegend">{Object.entries(RISK_LEVELS).map(([k, [l]]) => <span key={k}><i className={k} />{l} ({open.filter(r => riskLevel(r.probabilite, r.impact)[0] === k).length})</span>)}</div></div>;
}

// ---------- Problèmes ----------
export function Issues({ api, ctx, project, people, today, onChanged }) {
  return <RecordSection api={api} ctx={ctx} project={project} people={people} section="problemes" title="Problèmes et anomalies" icon={AlertTriangle} onChanged={onChanged} emptyText="Aucun problème signalé."
    defaults={{ type_probleme: "technique", gravite: "moyenne", statut: "ouvert" }}
    columns={[{ key: "titre", label: "Problème", render: r => <><strong data-i18n-skip="">{r.titre}</strong>{r.description && <small className="prj-sub">{r.description}</small>}</> }, { key: "type", label: "Type", render: r => labelOf(ISSUE_TYPES, r.type_probleme) },
      { key: "gravite", label: "Gravité", render: r => <Badge list={PRIORITIES} value={r.gravite} /> }, { key: "responsable_id", label: "Responsable", render: r => personLabel(people, r.responsable_id) },
      { key: "created_at", label: "Créé le", render: r => fmtDay(r.created_at) }, { key: "date_cible", label: "Date cible", render: r => <span className={r.date_cible && r.date_cible < today && !["resolu", "clos"].includes(r.statut) ? "prj-late" : ""}>{fmtDay(r.date_cible)}</span> },
      { key: "statut", label: "Statut", render: r => <Badge list={ISSUE_STATUSES} value={r.statut} /> }, { key: "resolution", label: "Résolution", render: r => <span data-i18n-skip="">{r.resolution || "—"}</span> }]}
    fields={[{ key: "titre", label: "Titre", required: true, wide: true }, { key: "type_probleme", label: "Type", type: "select", list: ISSUE_TYPES, required: true }, { key: "gravite", label: "Gravité", type: "select", list: PRIORITIES, required: true },
      { key: "responsable_id", label: "Responsable", type: "person" }, { key: "date_cible", label: "Date cible de résolution", type: "date" }, { key: "statut", label: "Statut", type: "select", list: ISSUE_STATUSES, required: true },
      { key: "description", label: "Description", type: "textarea" }, { key: "resolution", label: "Résolution", type: "textarea" }]} />;
}

// ---------- Réunions ----------
export function Meetings({ api, ctx, project, people, onCreateAction, onChanged }) {
  return <RecordSection api={api} ctx={ctx} project={project} people={people} section="reunions" title="Réunions et comptes rendus" icon={FileText} onChanged={onChanged} emptyText="Aucune réunion enregistrée."
    defaults={{ importante: false }}
    columns={[{ key: "debut", label: "Date", render: r => new Date(r.debut).toLocaleString(uiLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" }) },
      { key: "titre", label: "Réunion", render: r => <><strong data-i18n-skip="">{r.titre}</strong>{r.importante && <> <Badge tone="warn">Importante</Badge></>}{r.lieu && <small className="prj-sub">{r.lieu}</small>}</> },
      { key: "participants", label: "Participants", render: r => <span className="prj-avatars">{(r.participants || []).slice(0, 6).map(id => <Avatar key={id} name={personLabel(people, id)} size={24} />)}{(r.participants || []).length > 6 && <em>+{r.participants.length - 6}</em>}</span> },
      { key: "ordre_du_jour", label: "Ordre du jour", render: r => <span className="prj-clip" data-i18n-skip="">{r.ordre_du_jour || "—"}</span> }, { key: "decisions", label: "Décisions", render: r => <span className="prj-clip" data-i18n-skip="">{r.decisions || "—"}</span> }]}
    rowActions={r => ctx.rights.create && <button type="button" className="prj-icon" title="Créer une action (tâche) issue de cette réunion" aria-label="Créer une action" onClick={() => onCreateAction(r)}><Plus /></button>}
    fields={[{ key: "titre", label: "Titre", required: true, wide: true }, { key: "debut", label: "Début", type: "datetime", required: true }, { key: "fin", label: "Fin", type: "datetime" },
      { key: "lieu", label: "Lieu" }, { key: "importante", label: "Réunion importante", type: "bool", checkLabel: "Notifier les participants comme importante" },
      { key: "participants", label: "Participants", type: "people", hint: "Ctrl / Cmd + clic pour en choisir plusieurs." }, { key: "ordre_du_jour", label: "Ordre du jour", type: "textarea" },
      { key: "compte_rendu", label: "Compte rendu", type: "textarea", rows: 5 }, { key: "decisions", label: "Décisions", type: "textarea" }]} />;
}

// ---------- Réception et clôture ----------
export function Reception({ api, ctx, project, people, onChanged, onProjectPatch }) {
  const [busy, setBusy] = useState(false);
  const [evalText, setEvalText] = useState(project.evaluation_finale || ""), [note, setNote] = useState(project.note_finale || "");
  const toggle = async (r, k, reload) => { try { await api("/api/projets/" + project.id + "/checklist/" + r.id, { method: "PATCH", body: J({ [k]: !r[k] }) }); } finally { reload(); } };
  return <>
    <RecordSection api={api} ctx={ctx} project={project} people={people} section="checklist" title="Réception : points de contrôle et réserves" icon={CheckCircle2} onChanged={onChanged}
      emptyText="Aucun point de contrôle. Ajoutez le modèle standard ou vos propres points." defaults={{ phase: "reception" }}
      extraActions={({ reload, rows }) => ctx.rights.create && <button type="button" className="prj-btn" disabled={busy} onClick={async () => { setBusy(true); try { await api("/api/projets/" + project.id + "/checklist-modele", { method: "POST", body: J({}) }); reload(); } finally { setBusy(false); } }}><Layers /> Modèle standard</button>}
      summary={rows => { const done = rows.filter(r => r.fait).length, res = rows.filter(r => r.reserve && !r.reserve_levee).length;
        return <div className="prj-budget"><div className="prj-mini ok"><small>Points validés</small><strong>{done} / {rows.length}</strong></div><div className={"prj-mini " + (res ? "bad" : "ok")}><small>Réserves en cours</small><strong>{res}</strong><em>{res ? "À lever avant la clôture" : "Aucune réserve ouverte"}</em></div></div>; }}
      columns={[{ key: "fait", label: "Fait", width: 60, render: (r, reload) => <input type="checkbox" checked={!!r.fait} disabled={!ctx.rights.edit} aria-label="Fait" onChange={() => toggle(r, "fait", reload)} /> },
        { key: "libelle", label: "Point de contrôle", render: r => <><strong className={r.fait ? "prj-done" : ""}>{r.libelle}</strong>{r.commentaire && <small className="prj-sub" data-i18n-skip="">{r.commentaire}</small>}</> },
        { key: "phase", label: "Phase", render: r => r.phase === "cloture" ? "Clôture" : "Réception" },
        { key: "reserve", label: "Réserve", render: r => r.reserve ? (r.reserve_levee ? <Badge tone="ok">Levée</Badge> : <Badge tone="bad">Ouverte</Badge>) : "—" }, { key: "maj_par", label: "Mis à jour par", render: r => r.maj_par || "—" }]}
      fields={[{ key: "libelle", label: "Point de contrôle", required: true, wide: true }, { key: "phase", label: "Phase", type: "select", list: [["reception", "Réception"], ["cloture", "Clôture"]], required: true },
        { key: "fait", label: "Réalisé", type: "bool" }, { key: "reserve", label: "Réserve émise", type: "bool" }, { key: "reserve_levee", label: "Réserve levée", type: "bool" }, { key: "commentaire", label: "Commentaire / réserve", type: "textarea" }]} />
    <section className="prj-card"><header><h3><ShieldCheck /> Évaluation finale et clôture</h3></header>
      <div className="prj-form"><fieldset>
        <Field label="Note globale du projet (1 à 5)"><div className="prj-scale">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} disabled={!ctx.rights.edit} className={Number(note) === n ? "active" : ""} onClick={() => setNote(n)}>{n}</button>)}</div></Field>
        <Field label="Évaluation finale (retour d'expérience, écarts, enseignements)" wide><textarea rows={4} value={evalText} disabled={!ctx.rights.edit} onChange={e => setEvalText(e.target.value)} /></Field>
      </fieldset>
        {ctx.rights.edit && <div className="prj-actions end"><button type="button" className="prj-btn" onClick={() => onProjectPatch({ evaluation_finale: evalText, note_finale: note || null })}>Enregistrer l'évaluation</button>
          {project.statut !== "termine" && <button type="button" className="prj-btn go" onClick={() => onProjectPatch({ evaluation_finale: evalText, note_finale: note || null, statut: "termine", etape: "cloture" }, "Clôturer définitivement le projet ? Son statut passera à « Terminé » (fin réelle = aujourd'hui si elle est vide).")}><CheckCircle2 /> Clôturer le projet</button>}</div>}
      </div></section>
  </>;
}

// ---------- Documents ----------
const MAX = 10 * 1024 * 1024;
async function sha256(buf) { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join(""); }
export function Documents({ api, ctx, project }) {
  const [rows, setRows] = useState(null), [error, setError] = useState(""), [q, setQ] = useState(""), dq = useDebounced(q, 200), [cat, setCat] = useState("");
  const [upload, setUpload] = useState(null), [busy, setBusy] = useState(""), [confirmNode, ask] = useConfirm();
  const load = () => api("/api/projets/" + project.id + "/documents").then(setRows).catch(e => setError(e.message));
  useEffect(() => { load(); }, [project.id]);
  const send = async ({ file, categorie, parent, link, nom }) => {
    setError("");
    try {
      if (link) { await api("/api/projets/" + project.id + "/documents", { method: "POST", body: J({ nom, categorie, lien_externe: link, document_parent_id: parent || null }) }); setUpload(null); load(); return; }
      setBusy("Préparation…"); const f = await compressImage(file);
      if (f.size > MAX) throw new Error("Fichier trop volumineux (10 Mo maximum après compression).");
      const hash = await sha256(await f.arrayBuffer());
      const token = localStorage.getItem("engineering_token");
      const prep = await fetch("/api/projets/" + project.id + "/documents/preparer", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: J({ nom: f.name, mime: f.type || "application/octet-stream", taille: f.size, sha256: hash }) });
      const p = await prep.json().catch(() => ({}));
      if (!prep.ok) throw new Error(p.error || "Envoi impossible.");
      let path = p.reuse;
      if (!path) {
        setBusy("Envoi " + Math.round(f.size / 1024) + " Ko…");
        const up = await fetch(p.upload, { method: "PUT", headers: { "Content-Type": f.type || "application/octet-stream", "x-upsert": "false" }, body: f });
        if (!up.ok) { const t = await up.text().catch(() => ""); throw new Error(/mime|type/i.test(t) ? "Type de fichier non accepté." : /size|large/i.test(t) ? "Fichier trop volumineux." : "Envoi au stockage impossible."); }
        path = p.path;
      }
      await api("/api/projets/" + project.id + "/documents", { method: "POST", body: J({ nom: nom || f.name, categorie, storage_path: path, sha256: hash, taille: f.size, mime: f.type, document_parent_id: parent || null }) });
      setUpload(null); load();
    } catch (e) { setError(e.message); } finally { setBusy(""); }
  };
  const openDoc = async (d, dl) => { try { const r = await api("/api/projets/documents/" + d.id + "/lien" + (dl ? "?telecharger=1" : "")); window.open(r.url, "_blank", "noopener"); } catch (e) { setError(e.message); } };
  const remove = async d => { if (!(await ask("Supprimer le document « " + d.nom + " » (v" + d.version + ") ? Le fichier est effacé du stockage s'il n'est utilisé nulle part ailleurs.", { confirm: "Supprimer" }))) return;
    try { await api("/api/projets/" + project.id + "/documents/" + d.id, { method: "DELETE" }); load(); } catch (e) { setError(e.message); } };
  const groups = useMemo(() => {
    if (!rows) return [];
    const s = dq.trim().toLowerCase(), roots = new Map();
    for (const d of rows) { const k = d.document_parent_id || d.id; if (!roots.has(k)) roots.set(k, []); roots.get(k).push(d); }
    return [...roots.values()].map(v => v.sort((a, b) => b.version - a.version)).filter(v => (!cat || v[0].categorie === cat) && (!s || v.some(d => d.nom.toLowerCase().includes(s))));
  }, [rows, dq, cat]);
  return <section className="prj-card">
    <header><h3><FileText /> Documents du projet{rows && <span className="prj-count">{groups.length}</span>}</h3>
      {ctx.rights.create && <div className="prj-actions"><button type="button" className="prj-btn go" onClick={() => setUpload({ categorie: "specifications" })}><Upload /> Ajouter</button></div>}</header>
    <div className="prj-toolbar compact"><label className="prj-search"><Search /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un document" /></label>
      <Select list={DOC_CATEGORIES} value={cat} onChange={x => setCat(x || "")} empty="Toutes catégories" /><span className="prj-muted small">10 Mo max par fichier · images compressées automatiquement · doublons refusés</span></div>
    {error && <div className="prj-alert"><AlertTriangle />{error}</div>}
    {!rows ? <div className="prj-skel" /> : !groups.length ? <Empty icon={FileText} title={rows.length ? "Aucun document ne correspond" : "Aucun document"}>Spécifications, devis, plans, procédures, PV de réception…</Empty> :
      <div className="prj-docs">{groups.map(v => { const d = v[0]; return <div key={d.id} className="prj-doc">
        <span className="ico">{d.lien_externe ? <Link2 /> : <FileText />}</span>
        <div className="info"><strong data-i18n-skip="">{d.nom}</strong><small>{labelOf(DOC_CATEGORIES, d.categorie)} · v{d.version} · {d.taille ? Math.round(d.taille / 1024) + " Ko · " : ""}{d.depose_par} · {fmtDay(d.created_at)}</small>
          {v.length > 1 && <details><summary><History /> {v.length - 1} version(s) précédente(s)</summary>{v.slice(1).map(o => <div key={o.id} className="old"><span>v{o.version} · {fmtDay(o.created_at)} · {o.depose_par}</span><button type="button" className="prj-link" onClick={() => openDoc(o)}>Ouvrir</button>{ctx.rights.edit && <button type="button" className="prj-link danger" onClick={() => remove(o)}>Supprimer</button>}</div>)}</details>}</div>
        <div className="act"><button type="button" className="prj-icon" onClick={() => openDoc(d)} aria-label="Aperçu"><Eye /></button>{!d.lien_externe && <button type="button" className="prj-icon" onClick={() => openDoc(d, true)} aria-label="Télécharger"><Download /></button>}
          {ctx.rights.create && <button type="button" className="prj-icon" title="Nouvelle version" aria-label="Nouvelle version" onClick={() => setUpload({ categorie: d.categorie, parent: d.document_parent_id || d.id, parentName: d.nom })}><Upload /></button>}
          {ctx.rights.edit && <button type="button" className="prj-icon danger" onClick={() => remove(d)} aria-label="Supprimer"><Trash2 /></button>}</div></div>; })}</div>}
    {upload && <UploadForm initial={upload} busy={busy} onClose={() => !busy && setUpload(null)} onSend={send} />}
    {confirmNode}
  </section>;
}
function UploadForm({ initial, busy, onClose, onSend }) {
  const [file, setFile] = useState(null), [categorie, setCategorie] = useState(initial.categorie), [mode, setMode] = useState("file"), [link, setLink] = useState(""), [nom, setNom] = useState("");
  return <Modal title={initial.parent ? "Nouvelle version · " + initial.parentName : "Ajouter un document"} size="md" onClose={onClose}
    footer={<><button type="button" className="prj-btn" onClick={onClose} disabled={!!busy}>Annuler</button><button type="button" className="prj-btn go" disabled={!!busy || (mode === "file" ? !file : !link || !nom)} onClick={() => onSend({ file, categorie, parent: initial.parent, link: mode === "link" ? link : null, nom: mode === "link" ? nom : null })}>{busy || "Envoyer"}</button></>}>
    <div className="prj-form"><fieldset>
      <Field label="Source" wide><div className="prj-seg"><button type="button" className={mode === "file" ? "active" : ""} onClick={() => setMode("file")}><Upload /> Fichier</button><button type="button" className={mode === "link" ? "active" : ""} onClick={() => setMode("link")}><Link2 /> Lien (réseau, SharePoint…)</button></div></Field>
      <Field label="Catégorie" required wide><Select list={DOC_CATEGORIES} value={categorie} onChange={setCategorie} /></Field>
      {mode === "file" ? <Field label="Fichier" required wide hint="PDF, Word, Excel, PowerPoint, images, DWG/DXF, ZIP · 10 Mo maximum."><label className={"prj-drop" + (file ? " has" : "")}><input type="file" onChange={e => setFile(e.target.files?.[0] || null)} accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt,.csv,.zip,.dwg,.dxf" /><Upload /><strong>{file ? file.name : "Choisir un fichier"}</strong>{file && <small>{Math.round(file.size / 1024)} Ko</small>}</label></Field>
        : <><Field label="Nom du document" required wide><input value={nom} onChange={e => setNom(e.target.value)} maxLength={200} /></Field><Field label="Lien" required wide hint="https://…, \\serveur\dossier\fichier ou file:///…"><input value={link} onChange={e => setLink(e.target.value)} maxLength={1000} /></Field></>}
    </fieldset></div>
  </Modal>;
}

// ---------- Historique ----------
// Noms de champs et codes enregistrés dans l'historique, affichés avec les mêmes libellés que les écrans.
const FIELD_LABELS = { titre: "Titre", description: "Description", categorie: "Catégorie", type_projet: "Type de projet", chef_projet_id: "Chef de projet", service: "Service", unite: "Unité", debut_prevu: "Début prévu", fin_prevue: "Fin prévue",
  debut_reel: "Début réel", fin_reelle: "Fin réelle", priorite: "Priorité", statut: "Statut", etape: "Étape", budget_estime: "Budget estimé", budget_approuve: "Budget approuvé", avancement: "Avancement", avancement_manuel: "Mode d'avancement manuel",
  objectifs: "Objectifs", livrables: "Livrables", specifications: "Spécifications techniques", evaluation_finale: "Évaluation finale", note_finale: "Note finale", archive: "Archive", responsable_id: "Responsable", debut: "Début", echeance: "Échéance",
  poids: "Poids", duree_estimee_h: "Durée estimée (h)", duree_reelle_h: "Durée réelle (h)", ordre: "Ordre", parent_id: "Tâche mère", reunion_id: "Réunion" };
const CODE_LISTS = { categorie: [PROJECT_CATEGORIES], priorite: [PRIORITIES], statut: [PROJECT_STATUSES, TASK_STATUSES, MILESTONE_STATUSES, EXPENSE_STATUSES, RISK_STATUSES, ISSUE_STATUSES] };
const stageLabel = (code, ctx) => ctx.stages.find(s => s[0] === code)?.[1] || code;
function detailValue(key, value, ctx) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Oui" : "Non";
  if (key === "etape") return stageLabel(value, ctx);
  if (key.endsWith("_id") && ctx.people.some(p => p.id === value)) return ctx.people.find(p => p.id === value).nom;
  if (key.startsWith("budget_")) return money(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(String(value))) return fmtDay(value);
  for (const list of CODE_LISTS[key] || []) if (list.some(x => x[0] === value)) return labelOf(list, value);
  return String(value);
}
// Les anciens événements d'étape contiennent les codes (« creation → etude ») : on affiche les libellés.
const actionText = (action, ctx) => { const m = String(action || "").match(/^Étape : (.+) → (.+)$/); return m ? "Étape : " + stageLabel(m[1], ctx) + " → " + stageLabel(m[2], ctx) : action; };

export function Activity({ api, ctx, project }) {
  const [rows, setRows] = useState(null), [error, setError] = useState("");
  useEffect(() => { api("/api/projets/" + project.id + "/historique").then(setRows).catch(e => setError(e.message)); }, [project.id]);
  if (error) return <div className="prj-alert"><AlertTriangle />{error}</div>;
  if (!rows) return <div className="prj-skel" />;
  return <section className="prj-card"><header><h3><History /> Historique des activités</h3><small>300 derniers événements</small></header>
    {!rows.length ? <Empty icon={History} title="Aucune activité" /> : <ol className="prj-timeline">{rows.map(r => <li key={r.id}><i /><div><strong>{actionText(r.action, ctx)}</strong><small>{r.auteur || "—"} · {new Date(r.created_at).toLocaleString(uiLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" })}</small>
      {r.details && typeof r.details === "object" && Object.keys(r.details).length > 0 && !r.details.reference && <details><summary>Détails</summary><ul>{Object.entries(r.details).map(([k, d]) => <li key={k}><b>{FIELD_LABELS[k] || k}</b> : <span>{detailValue(k, d && typeof d === "object" ? d.avant : null, ctx)}</span> → <span>{detailValue(k, d && typeof d === "object" ? d.apres : d, ctx)}</span></li>)}</ul></details>}</div></li>)}</ol>}
  </section>;
}
