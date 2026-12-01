import React, { useState } from "react";
import { ArrowUpRight, Package } from "lucide-react";
import { stockRequestLines, warehouseSummary } from "./stockProModel.js";
import { money, recordName, StockGrid } from "./StockProRecords.jsx";

const number = (value, locale) => Number(value).toLocaleString(locale, {maximumFractionDigits: 3});
const numberKeys = new Set(["done", "open", "sourceBudget", "sourceCost"]);

export function StockLinks({pages, navigate}) {
  return <div className="stock-pro-links">{pages.map(([id, label]) => <button type="button" key={id} onClick={() => navigate(id)}>
    <span>{label}</span><ArrowUpRight size={17} aria-hidden="true" />
  </button>)}</div>;
}

export function StockOverview({data, locale, navigate, kind}) {
  const [warehouse, setWarehouse] = useState("");
  const [page, setPage] = useState(0);
  const summary = warehouseSummary(data);
  const pending = data.requests.filter(row => ["En attente", "Approuvée"].includes(row.status));
  const displayed = summary.balances.filter(row => !warehouse || row.warehouse === warehouse);
  const columns = [["item", "Article"], ["warehouse", "Magasin"], ["onHand", "Stock physique"], ["reserved", "Réservé"], ["available", "Disponible"]];
  const links = [["items", "Articles actifs", number(summary.active, locale)], ["warehouses", "Magasins", number(data.warehouses.length, locale)],
    ["requests", "Demandes en attente", number(summary.pending, locale)], ["reports", "Valeur estimée", money(summary.value, data, locale)]];
  if (kind === "reports") links.splice(0, 4, ["movements", "Mouvements de stock", number(data.movements.length, locale)],
    ["counts", "Comptages en cours", number(summary.inventory, locale)], ["items", "Articles sous le seuil", number(summary.alerts.length, locale)],
    ["items", "Valorisation au coût", money(summary.value, data, locale)]);
  return <>
    <div className="stock-pro-kpis">{links.map(([id, label, value]) => <button type="button" key={label} onClick={() => navigate(id)}>
      <span>{label}</span><strong>{value}</strong><ArrowUpRight size={16} aria-hidden="true" />
    </button>)}</div>
    {(kind !== "reports" && data.settings.notifications === "Oui") && <div className="stock-pro-alerts">
      <div className="stock-pro-card">
        <div className="stock-pro-card-head"><h3>Articles sous le seuil</h3><button type="button" className="stock-link" onClick={() => navigate("items")}>Voir les articles</button></div>
        {summary.alerts.length
          ? <ul>{summary.alerts.slice(0, 8).map(row => <li key={row.id}><span data-i18n-skip>{row.name}</span><span>{number(row.available, locale)} / {number(row.min, locale)}</span></li>)}</ul>
          : <p>Aucune alerte de réapprovisionnement.</p>}
      </div>
      <div className="stock-pro-card">
        <div className="stock-pro-card-head"><h3>Demandes à traiter</h3><button type="button" className="stock-link" onClick={() => navigate("requests")}>Voir les demandes</button></div>
        {pending.length ? <ul>{pending.slice(0, 8).map(row => <li key={row.id}><span>{row.reference}</span><span>{row.status}</span></li>)}</ul>
          : <p>Aucune demande à traiter.</p>}
      </div>
    </div>}
    {kind === "control" && <StockLinks navigate={navigate} pages={[
      ["requests", "Demande de pièces"], ["counts", "Comptages en cours"], ["transfers", "Transferts"]
    ]} />}
    {kind === "reports" && <StockMovementReport data={data} locale={locale} />}
    <div className="stock-pro-card">
      <div className="stock-pro-card-head"><h3>Disponibilité par magasin</h3>
        <label className="stock-pro-field"><span>Magasin</span>
          <select value={warehouse} onChange={event => {setWarehouse(event.target.value);setPage(0);}}>
            <option value="">Tous les magasins</option>
            {data.warehouses.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
          </select>
        </label>
      </div>
      <StockGrid columns={columns} rows={displayed} rowKey={row => row.item + "/" + row.warehouse}
        renderCell={(row, key) => key === "item" ? recordName(data, "items", row.item) : key === "warehouse"
          ? recordName(data, "warehouses", row.warehouse) : number(row[key], locale)} page={page} setPage={setPage} />
    </div>
  </>;
}

function StockMovementReport({data, locale}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const inRange = row => (!from || row.date >= from) && (!to || row.date <= to);
  const movements = data.movements.filter(inRange);
  const lines = [
    ["Entrées de stock", movements.filter(row => row.qty > 0).length],
    ["Sorties de stock", movements.filter(row => row.qty < 0).length]
  ];
  const max = Math.max(1, ...lines.map(([, amount]) => amount));
  return <div className="stock-pro-card">
    <div className="stock-pro-card-head"><h3>Activité sur la période</h3>
      <button type="button" className="secondary stock-button" onClick={() => downloadCsv("rapport-stock-essai.csv", ["Date", "Référence", "Type", "Article", "Magasin", "Quantité"],
        movements.map(row => [row.date, row.reference, row.type, recordName(data, "items", row.item), recordName(data, "warehouses", row.warehouse), row.qty]))}>Exporter le rapport</button>
    </div>
    <div className="stock-pro-fields">
      <label className="stock-pro-field"><span>Date début</span><input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
      <label className="stock-pro-field"><span>Date fin</span><input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
    </div>
    <div className="stock-pro-chart">{lines.map(([label, amount]) => <div key={label}>
      <div><span>{label}</span><strong>{number(amount, locale)}</strong></div>
      <div className="stock-pro-chart-track" aria-hidden="true"><span style={{width: (amount / max * 100) + "%"}} /></div>
    </div>)}</div>
  </div>;
}

export function StockMap({data, navigate}) {
  const [selected, setSelected] = useState(data.warehouses[0]?.id || "");
  const [locationId, setLocationId] = useState("");
  const locations = data.locations.filter(row => row.warehouse === selected);
  const lots = data.lots.filter(row => row.location === locationId);
  const serials = data.serials.filter(row => row.location === locationId);
  return <div className="stock-pro-card">
    <div className="stock-pro-card-head">
      <label className="stock-pro-field"><span>Magasin</span><select value={selected} onChange={event => {setSelected(event.target.value);setLocationId("");}}>
        {data.warehouses.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label>
      <button type="button" className="secondary stock-button" onClick={() => navigate("locations")}>Gérer les emplacements</button>
    </div>
    {locations.length ? <div className="stock-pro-map">
      {locations.map(row => <button type="button" key={row.id} aria-pressed={locationId === row.id} onClick={() => setLocationId(row.id)}>
        <Package size={20} aria-hidden="true" /><strong data-i18n-skip>{row.code}</strong><span data-i18n-skip>{row.name}</span>
        {row.aisle && <small data-i18n-skip>{row.aisle}</small>}
      </button>)}
    </div> : <p>Aucun emplacement dans ce magasin.</p>}
    {locationId && <div className="stock-pro-map-content">
      <h3 data-i18n-skip>{recordName(data, "locations", locationId)}</h3>
      {lots.length + serials.length > 0
        ? <ul>{[...lots, ...serials].map(row => <li key={row.id}>{row.reference} · {recordName(data, "items", row.item)}</li>)}</ul>
        : <p>Aucun lot ou numéro de série dans cet emplacement.</p>}
    </div>}
  </div>;
}

export function StockMobile({data, navigate}) {
  const pending = data.requests.filter(row => ["En attente", "Approuvée"].includes(row.status));
  return <>
    <StockLinks navigate={navigate} pages={[
      ["scanner", "Scanner un article ou un équipement"], ["requests", "Demandes de pièces"],
      ["reservations", "Préparer les réservations"], ["movements", "Saisir un mouvement"]
    ]} />
    <div className="stock-pro-card">
      <h3>Demandes à traiter</h3>
      {pending.length ? <ul>{pending.slice(0, 8).map(row =>
        <li key={row.id}>{row.reference} · {stockRequestLines(row).map(line => recordName(data, "items", line.item)).join(", ")} · {row.status}</li>)}</ul>
        : <p>Aucune demande à traiter.</p>}
    </div>
  </>;
}

export function StockProjectTimeline({data, locale, kind}) {
  const [project, setProject] = useState("");
  const [page, setPage] = useState(0);
  const tasks = data.tasks.filter(row => !project || row.project === project);
  const toTime = value => Date.parse(value + "T00:00:00Z");
  const dated = tasks.filter(row => row.due).map(row => ({...row, begin: toTime(row.start || row.due), end: toTime(row.due)}));
  const first = dated.length ? Math.min(...dated.map(row => row.begin)) : 0;
  const last = dated.length ? Math.max(...dated.map(row => row.end), first + 86400000) : 0;
  const label = value => new Date(value).toLocaleDateString(locale, {timeZone: "UTC"});
  const columns = [["title", "Projet"], ["done", "Tâches terminées"], ["open", "Tâches ouvertes"], ["due", "Échéance"]];
  const sourceColumns = [["sourceProgress", "Avancement source"], ["sourceBudget", "Budget source"], ["sourceCost", "Coût réel source"]]
    .filter(([key]) => data.projects.some(row => row[key] != null));
  const reports = data.projects.filter(row => !project || row.id === project).map(row => ({
    id: row.id, title: row.name, due: row.due, sourceProgress: row.sourceProgress, sourceBudget: row.sourceBudget, sourceCost: row.sourceCost,
    done: tasks.filter(task => task.project === row.id && task.status === "Terminé").length,
    open: tasks.filter(task => task.project === row.id && task.status !== "Terminé").length
  }));
  return <div className="stock-pro-card">
    <label className="stock-pro-field"><span>Projet</span><select value={project} onChange={event => {setProject(event.target.value);setPage(0);}}>
      <option value="">Tous les projets</option>
      {data.projects.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    {kind === "projectReports" ? <StockGrid columns={[...columns, ...sourceColumns]} rows={reports} rowKey={row => row.id}
      renderCell={(row, value) => value === "due" ? row.due && label(toTime(row.due)) || "—" : row[value] == null ? "—" :
        value === "sourceProgress" ? number(row[value], locale) + " %" : numberKeys.has(value) ? number(row[value], locale) : row[value]}
      page={page} setPage={setPage} /> :
      dated.length ? <div className="stock-pro-timeline">
        <div className="stock-pro-timeline-axis"><span>{label(first)}</span><span>{label(last)}</span></div>
        {dated.map(row => <div key={row.id} className="stock-pro-timeline-row">
          <div data-i18n-skip><strong>{row.name}</strong><small>{label(row.begin)} → {label(row.end)} · {row.status}</small></div>
          <div className="stock-pro-timeline-track" aria-hidden="true"><span style={{
            left: `min(${(row.begin - first) * 100 / (last - first)}%, calc(100% - 4px))`,
            width: `max(4px, ${(row.end - row.begin) * 100 / (last - first)}%)`
          }} /></div>
        </div>)}
      </div> : <p>Aucune tâche planifiée.</p>}
  </div>;
}

export function downloadCsv(filename, columns, rows) {
  const cell = value => {
    const raw = String(value ?? "");
    const sanitized = typeof value === "string" && /^[\s\uFEFF]*[=+@-]/u.test(raw) ? "'" + raw : raw;
    return '"' + sanitized.replaceAll('"', '""') + '"';
  };
  const content = "\uFEFF" + [columns, ...rows].map(row => row.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], {type: "text/csv;charset=utf-8"}));
  const link = Object.assign(document.createElement("a"), {href: url, download: filename});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
