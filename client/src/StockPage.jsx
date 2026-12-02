import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Boxes, ClipboardList, History, LayoutDashboard, RefreshCw, Search, Wrench, X } from "lucide-react";
import { isAdmin, normAccess, permittedModule } from "./accessPolicy.js";
import { localisationLabel, localisationSite } from "./locationModel.js";
import { supportsStockProTest } from "./stockProAvailability.js";
import "./stockPage.css";

const StockProWorkspace = lazy(() => import("./StockProWorkspace.jsx"));
const LiveStockEquipment = lazy(() => import("./StockEquipment.jsx").then(module => ({default: module.LiveStockEquipment})));
const tabs = [
  ["overview", "Vue d’ensemble", LayoutDashboard],
  ["catalog", "Catalogue", Boxes],
  ["machines", "Compatibilité machines", Wrench],
  ["history", "Consommations", History]
];
const pageSize = 20;

function indexUnique(parts, field) {
  const index = new Map();
  for (const part of parts) {
    const value = normAccess(part[field]);
    if (value) index.set(value, index.has(value) ? null : part.id);
  }
  return index;
}

function buildStockIndex(data) {
  if (!data) return null;
  const partsById = new Map(data.parts.map(part => [part.id, part]));
  const machinesByTag = new Map(data.machines.map(machine => [machine.tag, {
    ...machine,
    site: machine.site || (machine.unite && localisationSite(machine.unite)),
    location: localisationLabel(machine.unite)
  }]));
  const byReference = indexUnique(data.parts, "reference");
  const byName = indexUnique(data.parts, "nom");
  const enrich = row => {
    const partId = row.piece_id ?? (row.reference
      ? byReference.get(normAccess(row.reference))
      : byName.get(normAccess(row.nom)));
    return { ...row, part: partsById.get(partId), equipment: machinesByTag.get(row.machine) };
  };
  return { ...data, machines: [...machinesByTag.values()], links: data.links.map(enrich), history: data.history.map(enrich) };
}

function StockTable({ headers, rows, renderRow, empty, locale }) {
  const [page, setPage] = useState(0);
  if (!rows.length) return <div className="stock-empty empty">{empty}</div>;
  const lastPage = Math.ceil(rows.length / pageSize) - 1;
  const current = Math.min(page, lastPage);
  const first = current * pageSize;
  return <>
    <div className="tableWrap stock-table" tabIndex={0} aria-label="Tableau du magasin">
      <table>
        <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{rows.slice(first, first + pageSize).map(renderRow)}</tbody>
      </table>
    </div>
    {lastPage > 0 && <div className="stock-pagination">
      <button type="button" className="secondary" onClick={() => setPage(current - 1)} disabled={current === 0}>Précédent</button>
      <span aria-live="polite">{(first + 1).toLocaleString(locale)}–{Math.min(rows.length, first + pageSize).toLocaleString(locale)} / {rows.length.toLocaleString(locale)}</span>
      <button type="button" className="secondary" onClick={() => setPage(current + 1)} disabled={current === lastPage}>Suivant</button>
    </div>}
  </>;
}

function displayDate(value, locale) {
  if (!value) return "—";
  const day = String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const date = new Date(day ? day + "T00:00:00Z" : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { timeZone: "UTC" });
}

export default function StockPage({ user, api, language, initialEquipmentId, onClearEquipmentLink, onOpenEngineeringSettings, originalShell = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState("overview");
  const [query, setQuery] = useState("");
  const [site, setSite] = useState("");
  const [machine, setMachine] = useState("");
  const [part, setPart] = useState(null);
  const [equipmentOpen, setEquipmentOpen] = useState(Boolean(initialEquipmentId));
  const [selectedEquipment, setSelectedEquipment] = useState(initialEquipmentId);
  const testHost = supportsStockProTest(window.location.hostname);
  const shared = import.meta.env.VITE_STOCK_TEST_SHARED === "1";
  const canManageStock = isAdmin(user);
  const proAvailable = testHost && (canManageStock || (shared && permittedModule(user, "stock") && permittedModule(user, "machines")));
  const [proOpen, setProOpen] = useState(proAvailable);
  const equipmentAvailable = permittedModule(user, "machines") && testHost;
  const locale = language === "en" ? "en-GB" : "fr-FR";

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    api("/api/stock/context", { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setData(null);
      setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, refresh]);

  const stock = useMemo(() => buildStockIndex(data), [data]);
  const sites = [...new Set(stock?.machines.map(row => row.site).filter(Boolean) || [])].sort();
  const machines = stock?.machines.filter(row => !site || row.site === site) || [];
  const search = normAccess(query);
  const matches = values => !search || normAccess(values.filter(Boolean).join(" ")).includes(search);
  const inMachineScope = row => (!machine || row.machine === machine) && (!site || row.equipment?.site === site);
  const scopedLinks = stock?.links.filter(inMachineScope) || [];
  const scopedHistory = stock?.history.filter(inMachineScope) || [];
  const relatedIds = site || machine
    ? new Set([...scopedLinks, ...scopedHistory].map(row => row.part?.id))
    : null;
  const matchesRow = row => (!part || row.part?.id === part.id) &&
    matches([row.nom, row.reference, row.part?.nom, row.part?.reference, row.machine,
      row.equipment?.designation, row.equipment?.location, row.wo]);
  const links = scopedLinks.filter(matchesRow);
  const history = scopedHistory.filter(matchesRow);
  const matchingPartIds = new Set([...links, ...history].map(row => row.part?.id));
  const catalog = stock?.parts.filter(row => (!relatedIds || relatedIds.has(row.id)) &&
    (!part || row.id === part.id) && (matches([row.nom, row.reference, row.description]) || matchingPartIds.has(row.id))) || [];
  const visibleTabs = tabs.filter(([id]) =>
    (id !== "machines" || stock?.showMachines) && (id !== "history" || stock?.showHistory));
  const activeTab = visibleTabs.some(([id]) => id === tab) ? tab : "overview";
  const tableKey = JSON.stringify([activeTab, query, site, machine, part?.id]);

  function openPart(row, nextTab) {
    setPart(row);
    setQuery("");
    setTab(nextTab);
  }

  const reload = () => setRefresh(value => value + 1);
  const catalogLink = row => row.part
    ? <button type="button" className="stock-link" data-i18n-skip onClick={() => openPart(row.part, "catalog")}>{row.part.nom}</button>
    : <span data-i18n-skip>{row.nom || "—"}</span>;
  const equipmentCell = row => <td data-i18n-skip>
    <strong>{row.machine || "—"}</strong>
    {row.equipment?.designation && <small>{row.equipment.designation}</small>}
  </td>;
  const locationCell = row => <td data-i18n-skip>{[row.equipment?.site, row.equipment?.location].filter(Boolean).join(" · ") || "—"}</td>;

  const fallback = <div className="stock-empty empty" role="status">Chargement…</div>;
  if (proOpen && proAvailable && (canManageStock || !equipmentOpen)) return <Suspense fallback={fallback}>
    <StockProWorkspace originalShell={originalShell} userId={user.id} canManage={canManageStock} language={language} api={api} initialEquipmentId={initialEquipmentId}
      stockReference={{stock: data, loading, error, onReload: reload}} onOpenEngineeringSettings={onOpenEngineeringSettings}
      onClearEquipmentLink={onClearEquipmentLink} goBack={() => {setProOpen(false);setEquipmentOpen(false);onClearEquipmentLink();}} />
  </Suspense>;
  if (equipmentOpen && equipmentAvailable) return <Suspense fallback={fallback}>
    <LiveStockEquipment api={api} language={language} userId={user.id} selectedId={selectedEquipment}
      onSelect={id => {if (!id) onClearEquipmentLink();setSelectedEquipment(id);}}
      onBack={() => {setEquipmentOpen(false);setSelectedEquipment("");onClearEquipmentLink();}} />
  </Suspense>;

  return <section className="stock-page" aria-labelledby="stock-title">
    <header className="pageTitle stock-heading">
      <div><h2 id="stock-title">Stock et Magasin</h2><p>Pièces de rechange et consommations de maintenance</p></div>
      <div className="stock-actions">
        {proAvailable && <button type="button" className="primary stock-button" onClick={() => setProOpen(true)}><Boxes size={16} /> Ouvrir Gestion Stock Pro</button>}
        {equipmentAvailable && <button type="button" className="secondary stock-button" onClick={() => {setSelectedEquipment("");setEquipmentOpen(true);}}><Wrench size={16} /> Équipements</button>}
        <button type="button" className="secondary stock-button" disabled={loading} onClick={reload}><RefreshCw size={16} /> Actualiser</button>
      </div>
    </header>
    {initialEquipmentId && !equipmentAvailable && <div className="formError" role="alert">Accès au dossier équipement non autorisé.</div>}
    {loading && <div className="stock-empty empty" role="status">Chargement…</div>}
    {error && <div className="formError" role="alert">Chargement du magasin impossible.</div>}
    {!loading && stock && <>
      <nav className="stock-tabs" aria-label="Pages du magasin">
        {visibleTabs.map(([id, label, Icon]) => <button type="button" key={id} aria-current={activeTab === id ? "page" : undefined}
          onClick={() => setTab(id)}><Icon size={18} aria-hidden="true" />{label}</button>)}
      </nav>
      <div className="stock-filters">
        <label className="stock-search">Recherche
          <span><Search size={17} aria-hidden="true" /><input value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Référence, pièce, machine ou WO" /></span>
        </label>
        {stock.showMachines && <>
          <label>Site<select value={site} onChange={event => { setSite(event.target.value); setMachine(""); }}>
            <option value="">Tous les sites</option>
            {sites.map(value => <option key={value} value={value} data-i18n-skip>{value}</option>)}
          </select></label>
          <label>Machine<select value={machine} onChange={event => setMachine(event.target.value)}>
            <option value="">Toutes les machines</option>
            {machines.map(row => <option key={row.tag} value={row.tag} data-i18n-skip>{row.tag}{row.designation && " · " + row.designation}</option>)}
          </select></label>
        </>}
        {(query || site || machine) && <button type="button" className="secondary stock-button"
          onClick={() => { setQuery(""); setSite(""); setMachine(""); }}>Réinitialiser</button>}
      </div>
      {part && <div className="stock-selection">
        <span>Pièce sélectionnée</span>
        <button type="button" className="secondary stock-button" title="Effacer la sélection" onClick={() => setPart(null)}>
          <span data-i18n-skip>{part.reference ? part.reference + " · " : ""}{part.nom}</span>
          <X size={16} aria-hidden="true" />
        </button>
      </div>}
      {activeTab === "overview" && <div className="stock-metrics">
        <button type="button" onClick={() => setTab("catalog")}><Boxes aria-hidden="true" /><span>Références du catalogue</span>
          <strong>{catalog.length.toLocaleString(locale)}</strong></button>
        {stock.showMachines && <button type="button" onClick={() => setTab("machines")}><Wrench aria-hidden="true" /><span>Associations pièce–machine</span>
          <strong>{links.length.toLocaleString(locale)}</strong></button>}
        {stock.showHistory && <button type="button" onClick={() => setTab("history")}><ClipboardList aria-hidden="true" /><span>Lignes de consommation</span>
          <strong>{history.length.toLocaleString(locale)}</strong></button>}
      </div>}
      {activeTab === "catalog" && <StockTable key={tableKey} locale={locale} rows={catalog} empty="Aucune référence sur cette sélection."
        headers={["Référence", "Pièce", "Description", "Statut", ...(stock.showMachines ? ["Consulter"] : [])]}
        renderRow={row => <tr key={row.id}>
          <td data-i18n-skip>{row.reference || "—"}</td><td data-i18n-skip><strong>{row.nom}</strong></td>
          <td data-i18n-skip>{row.description || "—"}</td><td>{row.actif ? "Actif" : "Inactif"}</td>
          {stock.showMachines && <td><div className="stock-row-actions">
            <button type="button" className="stock-link" onClick={() => openPart(row, "machines")}>Machines</button>
            {stock.showHistory && <button type="button" className="stock-link" onClick={() => openPart(row, "history")}>Consommations</button>}
          </div></td>}
        </tr>} />}
      {activeTab === "machines" && <StockTable key={tableKey} locale={locale} rows={links} empty="Aucune association sur cette sélection."
        headers={["Référence", "Pièce", "Machine", "Localisation"]}
        renderRow={row => <tr key={row.id}>
          <td data-i18n-skip>{row.reference || row.part?.reference || "—"}</td><td>{catalogLink(row)}</td>
          {equipmentCell(row)}{locationCell(row)}
        </tr>} />}
      {activeTab === "history" && <StockTable key={tableKey} locale={locale} rows={history} empty="Aucune consommation sur cette sélection."
        headers={["Date", "WO", "Pièce", "Machine", "Localisation", "Quantité consommée"]}
        renderRow={row => <tr key={row.id}>
          <td data-i18n-skip>{displayDate(row.date_utilisation, locale)}</td><td data-i18n-skip>{row.wo || "—"}</td><td>{catalogLink(row)}</td>
          {equipmentCell(row)}{locationCell(row)}
          <td data-i18n-skip>{row.quantite == null ? "—" : Number(row.quantite).toLocaleString(locale)}</td>
        </tr>} />}
    </>}
  </section>;
}
