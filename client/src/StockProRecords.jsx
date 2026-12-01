import React, { useId, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { normAccess } from "./accessPolicy.js";
import { amountPaid, documentTotal, stockBalances, stockRequestLines, today, transitionOptions } from "./stockProModel.js";
import { columnTitles, recordPages } from "./stockProPages.js";
import StockIssueSlip from "./StockIssueSlip.jsx";

export const money = (value, data, locale) => new Intl.NumberFormat(locale, {
  style: "currency", currency: data.settings.currency
}).format(value);

const formatNumber = (value, locale) => Number(value).toLocaleString(locale, {maximumFractionDigits: 3});
const dateKeys = new Set(["date", "start", "due", "expiry", "requiredDate"]);
const paginateAt = 14;

export function recordName(data, source, id) {
  const row = data[source]?.find(record => record.id === id);
  if (!row) return "—";
  return [row.code, row.name].filter(Boolean).join(" · ") || row.reference || "—";
}

const documentKind = row => row.documentType || (row.type === "Retour fournisseur" ? "purchases" : row.type === "Retour client" ? "sales" : "");

function optionValues(field, data, draft) {
  if (field.type === "choice") return field.values.map(value => Array.isArray(value) ? value : [value, value]);
  if (field.type === "document") {
    const kind = documentKind(draft);
    if (!["sales", "purchases"].includes(kind)) return [];
    const requiredStatus = kind === "sales" ? "Facturée" : "Réceptionné";
    return data[kind].filter(row => row.status === requiredStatus && (!draft.documentType || amountPaid(data, kind, row.id) < documentTotal(row)))
      .map(row => [row.id, row.reference]);
  }
  return data[field.source].filter(row => (field.source !== "items" || row.status !== "Archivé") &&
    (field.source !== "locations" || row.warehouse === draft.warehouse) &&
    (field.source !== "tasks" || !draft.project || row.project === draft.project))
    .map(row => [row.id, [row.code, row.name].filter(Boolean).join(" · ") || row.reference]);
}

function startFields(fields, existing = {}) {
  return Object.fromEntries(fields.map(field => [field.key, existing[field.key] ??
    (field.type === "date" ? today() : field.type === "number" ? (field.min || 0) : "")]));
}

function coerce(fields, raw) {
  return Object.fromEntries(fields.map(field => [field.key, field.type === "number"
    ? Number(raw[field.key]) : String(raw[field.key] ?? "").trim()]));
}

function StockFormField({field, value, setValue, data, context}) {
  const id = useId();
  const select = ["choice", "relation", "document"].includes(field.type);
  return <div className="stock-pro-field">
    <label htmlFor={id}>{field.label}</label>
    {select
      ? <select id={id} value={value} onChange={event => setValue(event.target.value)} required={!field.optional}>
          <option value="">Sélectionner…</option>
          {optionValues(field, data, context).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      : <input id={id} type={field.type} value={value} onChange={event => setValue(event.target.value)}
          min={field.min} step={field.type === "number" ? (field.step || 0.001) : undefined}
          maxLength={field.type === "text" ? 160 : undefined} required={!field.optional && field.type !== "text"} />}
  </div>;
}

export function StockRecordForm({kind, title, data, initial = {}, onSave, onClose}) {
  const page = recordPages[kind];
  const [values, setValues] = useState(() => startFields(page.fields, initial));
  const [lines, setLines] = useState(() => page.lines
    ? [{id: crypto.randomUUID(), values: startFields(page.lines)}] : []);
  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);
  const submit = async event => {
    event.preventDefault();
    const input = coerce(page.fields, values);
    if (page.fields.some(field => !field.optional && input[field.key] === "")) {
      setError("Renseignez tous les champs requis.");
      return;
    }
    if (page.lines) input.lines = lines.map(line => coerce(page.lines, line.values));
    if (saving) return;
    setSaving(true);
    try {
      await onSave(input, initial.id);
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  const setField = (key, value) => setValues(previous => ({
    ...previous, [key]: value,
    ...(key === "warehouse" && "location" in previous ? {location: ""} : {}),
    ...((key === "documentType" || key === "type") && "document" in previous ? {document: ""} : {}),
    ...(key === "project" && "predecessor" in previous ? {predecessor: "", successor: ""} : {})
  }));

  return <form className="stock-pro-card stock-pro-editor" onSubmit={submit}>
    <div className="stock-pro-card-head">
      <h3>{title}</h3>
      {onClose && <button type="button" className="secondary stock-button" onClick={onClose}><X size={16} /> Fermer</button>}
    </div>
    {error && <div className="formError" role="alert">{error}</div>}
    <div className="stock-pro-fields">
      {page.fields.map(field => <StockFormField key={field.key} field={field} value={values[field.key]}
        setValue={value => setField(field.key, value)} data={data} context={values} />)}
    </div>
    {page.lines && <div className="stock-pro-lines">
      <h4>Lignes du document</h4>
      {lines.map((line, index) => <fieldset key={line.id}>
        <legend>{"Ligne " + (index + 1)}</legend>
        <div className="stock-pro-fields">
          {page.lines.map(field => <StockFormField key={field.key} field={field} value={line.values[field.key]}
            setValue={value => setLines(previous => previous.map(row => row.id === line.id
              ? {...row, values: {...row.values, [field.key]: value}} : row))} data={data} context={values} />)}
          {lines.length > 1 && <button className="secondary stock-button stock-pro-line-action" type="button"
            onClick={() => setLines(previous => previous.filter(row => row.id !== line.id))}>Retirer la ligne</button>}
        </div>
      </fieldset>)}
      <button type="button" className="secondary stock-button"
        onClick={() => setLines(previous => [...previous, {id: crypto.randomUUID(), values: startFields(page.lines)}])}>
        <Plus size={16} /> Ajouter une ligne
      </button>
    </div>}
    <button type="submit" className="primary stock-button" disabled={saving}>Enregistrer</button>
  </form>;
}

function displayCell(data, kind, row, key, locale, availability) {
  const detail = recordPages[kind].fields.find(field => field.key === key);
  if (key === "assignee" && !row[key] && row.sourceResponsible) return row.sourceResponsible;
  if (detail?.type === "relation") return recordName(data, detail.source, row[key]);
  if (key === "available") return formatNumber(availability.get(row.id) || 0, locale);
  if (key === "lines") return formatNumber((kind === "requests" ? stockRequestLines(row) : row.lines).length, locale);
  if (kind === "requests" && key === "equipment") return row.equipmentLabel || recordName(data, "equipment", row.equipment);
  if (key === "total") return money(documentTotal(row), data, locale);
  if (key === "remaining") return money(Math.max(0, documentTotal(row) - amountPaid(data, kind, row.id)), data, locale);
  if (key === "document") return data[documentKind(row)]?.find(record => record.id === row.document)?.reference || "—";
  if (key === "documentType") return row.documentType === "sales" ? "Facture de vente" : "Bon d’achat";
  if (key === "progress") {
    const tasks = data.tasks.filter(task => task.project === row.id);
    return tasks.filter(task => task.status === "Terminé").length + " / " + tasks.length;
  }
  if (["amount", "price"].includes(key) && row[key] != null) return money(row[key], data, locale);
  if (dateKeys.has(key) && row[key]) return new Date(row[key] + "T00:00:00Z").toLocaleDateString(locale, {timeZone: "UTC"});
  if (typeof row[key] === "number") return formatNumber(row[key], locale);
  return row[key] || "—";
}

export function StockGrid({columns, rows, rowKey, renderCell, actions, page = 0, setPage}) {
  const lastPage = Math.max(0, Math.ceil(rows.length / paginateAt) - 1);
  const current = Math.min(page, lastPage);
  const first = current * paginateAt;
  return rows.length ? <>
    <div className="tableWrap stock-table stock-pro-table" tabIndex={0}>
      <table>
        <thead><tr>{columns.map(([key, title]) => <th key={key} scope="col">{title}</th>)}{actions && <th scope="col">Actions</th>}</tr></thead>
        <tbody>{rows.slice(first, first + paginateAt).map(row => <tr key={rowKey(row)}>
          {columns.map(([key]) => <td key={key} data-i18n-skip>{renderCell(row, key)}</td>)}
          {actions && <td><div className="stock-pro-row-actions">{actions(row)}</div></td>}
        </tr>)}</tbody>
      </table>
    </div>
    {setPage && lastPage > 0 && <div className="stock-pagination">
      <button type="button" className="secondary" onClick={() => setPage(current - 1)} disabled={!current}>Précédent</button>
      <span>{first + 1}–{Math.min(first + paginateAt, rows.length)} / {rows.length}</span>
      <button type="button" className="secondary" onClick={() => setPage(current + 1)} disabled={current >= lastPage}>Suivant</button>
    </div>}
  </> : <div className="stock-empty empty">Aucun enregistrement correspondant.</div>;
}

export function StockRecords({kind, data, locale, onSave, onTransition, printSettings, initialQuery = ""}) {
  const spec = recordPages[kind];
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const statuses = [...new Set(data[kind].map(row => row.status).filter(Boolean))];
  const availability = new Map();
  if (kind === "items") {
    for (const balance of stockBalances(data).values()) {
      availability.set(balance.item, (availability.get(balance.item) || 0) + balance.available);
    }
  }
  const renderCell = (row, key) => displayCell(data, kind, row, key, locale, availability);
  const rows = data[kind].filter(row => (!status || row.status === status) && (!query ||
    normAccess(spec.columns.map(key => renderCell(row, key)).join(" ") + " " + (row.barcode || "")).includes(normAccess(query))));
  const document = data[kind].find(row => row.id === details);
  const change = async (action, row) => {
    setError("");
    try { await onTransition(kind, row.id, action); } catch (failure) { setError(failure.message); }
  };

  return <div className="stock-pro-records">
    <div className="stock-pro-toolbar">
      <label className="stock-pro-field">
        <span>Recherche</span><div className="stock-pro-search"><Search size={16} aria-hidden="true" />
          <input value={query} onChange={event => {setQuery(event.target.value);setPage(0);}} placeholder="Filtrer les enregistrements" /></div>
      </label>
      {!!statuses.length && <label className="stock-pro-field">
        <span>Statut</span><select value={status} onChange={event => {setStatus(event.target.value);setPage(0);}}>
          <option value="">Tous les statuts</option>{statuses.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>}
      <button className="primary stock-button" type="button" onClick={() => setEditing({})}><Plus size={17} /> Ajouter</button>
    </div>
    {error && <div className="formError" role="alert">{error}</div>}
    {editing && <StockRecordForm key={editing.id || "new"} kind={kind} title={editing.id ? "Modifier" : "Nouvel enregistrement"}
      data={data} initial={editing} onSave={async (input, id) => {await onSave(kind, input, id);setEditing(null);}} onClose={() => setEditing(null)} />}
    {document && <div className="stock-pro-card">
      <div className="stock-pro-card-head"><h3>{document.reference}</h3>
        <button type="button" className="secondary stock-button" onClick={() => setDetails(null)}>Fermer</button></div>
      {kind === "requests" && document.note && <p>{document.note}</p>}
      {kind === "requests" && ["Approuvée", "Distribuée"].includes(document.status) &&
        <StockIssueSlip request={document} data={data} settings={printSettings} locale={locale} />}
      <ol>{(kind === "requests" ? stockRequestLines(document) : document.lines).map(line => <li key={line.item}>{recordName(data, "items", line.item)} · {
        kind === "counts" ? line.counted + " / " + line.expected : line.qty
      }{line.price != null && " · " + money(line.price, data, locale)}</li>)}</ol>
    </div>}
    <StockGrid columns={spec.columns.map(key => [
      key, spec.fields.find(field => field.key === key)?.label || columnTitles[key]
    ])} rows={rows} rowKey={row => row.id} renderCell={renderCell} page={page} setPage={setPage}
      actions={spec.edit || spec.lines || data[kind].some(row => transitionOptions(kind, row).length) ? row => <>
        {spec.edit && <button type="button" className="secondary" onClick={() => setEditing(row)}>Modifier</button>}
        {spec.lines && <button type="button" className="secondary" onClick={() => setDetails(row.id)}>Détails</button>}
        {onTransition && transitionOptions(kind, row).map(action => <button type="button" className="secondary"
          key={action} onClick={() => change(action, row)}>{action}</button>)}
      </> : undefined} />
  </div>;
}
