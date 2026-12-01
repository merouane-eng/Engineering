import React, { useId, useMemo, useState } from "react";
import { ArrowUpRight, Box, ClipboardList, FlaskConical, MapPin, RefreshCw, Search, Wrench, X } from "lucide-react";
import { normAccess } from "./accessPolicy.js";
import { canonicalLocalisationCode, localisationLabel, localisationSite } from "./locationModel.js";
import { StockGrid } from "./StockProRecords.jsx";
import "./stockProReference.css";

const catalogViews = [
  ["catalog", "Catalogue", Box],
  ["machines", "Compatibilités", Wrench],
  ["history", "Consommations", ClipboardList]
];

const catalogColumns = [
  ["reference", "Référence"], ["nom", "Pièce"], ["description", "Description"], ["actif", "Statut"]
];
const machineColumns = [
  ["reference", "Référence"], ["nom", "Pièce"], ["machine", "Équipement"], ["location", "Localisation"]
];
const historyColumns = [
  ["date_utilisation", "Date"], ["wo", "WO"], ["nom", "Pièce"], ["machine", "Équipement"], ["quantite", "Quantité consommée"]
];
const organizationColumns = [["site", "Site"], ["localisation", "Localisation"], ["machines", "Équipements"]];
const noValue = "—";

function equipmentLocation(machine) {
  const code = canonicalLocalisationCode(machine?.unite);
  return {
    code,
    site: machine?.site || (code ? localisationSite(code) : ""),
    localisation: localisationLabel(code)
  };
}

function lookupCatalog(stock) {
  const parts = stock?.parts || [];
  const machines = (stock?.machines || []).map(machine => ({...machine, ...equipmentLocation(machine)}));
  const machineByTag = new Map(machines.map(machine => [machine.tag, machine]));
  const partById = new Map(parts.map(part => [String(part.id), part]));
  const indexes = ["reference", "nom"].map(field => {
    const index = new Map();
    for (const part of parts) {
      const key = normAccess(part[field]);
      if (key) index.set(key, index.has(key) ? null : part);
    }
    return index;
  });
  function enrich(row) {
    const part = row.piece_id == null
      ? row.reference ? indexes[0].get(normAccess(row.reference)) : indexes[1].get(normAccess(row.nom))
      : partById.get(String(row.piece_id));
    return {...row, part, equipment: machineByTag.get(row.machine)};
  }
  return {
    parts,
    machines,
    links: (stock?.links || []).map(enrich),
    history: (stock?.history || []).map(enrich)
  };
}

function formatDate(value, locale) {
  if (!value) return noValue;
  const day = String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const date = new Date(day ? day + "T00:00:00Z" : value);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(locale, {timeZone: "UTC"});
}

function referenceState(loading, error, stock) {
  if (loading) return {text: "Chargement du référentiel Engineering…", error: false};
  if (error || !stock) return {text: "Le référentiel Engineering est indisponible.", error: true};
  return null;
}

function Refresh({loading, onReload}) {
  return <button type="button" className="secondary stock-button" disabled={loading} onClick={onReload}>
    <RefreshCw size={16} aria-hidden="true" /> Actualiser
  </button>;
}

function FilterSelect({label, value, onChange, children}) {
  const id = useId();
  return <div className="stock-pro-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
  </div>;
}

function SearchFilter({label, value, placeholder, onChange}) {
  const id = useId();
  return <div className="stock-pro-field">
    <label htmlFor={id}>{label}</label>
    <div className="stock-pro-search">
      <Search size={16} aria-hidden="true" />
      <input id={id} type="search" value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />
    </div>
  </div>;
}

function uniqueSites(machines, locale) {
  return [...new Set(machines.map(machine => machine.site).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
}

export function StockProCatalog({stock, loading, error, onReload, initialQuery = "", onOpenEquipment, onOpenSimulation, locale = "fr-FR"}) {
  const data = useMemo(() => lookupCatalog(stock), [stock]);
  const [view, setView] = useState("catalog");
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState("");
  const [site, setSite] = useState("");
  const [tag, setTag] = useState("");
  const [part, setPart] = useState(null);
  const [page, setPage] = useState(0);

  const available = catalogViews.filter(([id]) => id === "catalog" ||
    (id === "machines" && stock?.showMachines) || (id === "history" && stock?.showHistory));
  const activeView = available.some(([id]) => id === view) ? view : "catalog";
  const siteMachines = data.machines.filter(machine => !site || machine.site === site);
  const lookup = normAccess(query);
  const partId = part == null ? "" : String(part.id);
  const matchesSearch = (...values) => normAccess(values.filter(Boolean).join(" ")).includes(lookup);
  const equipmentMatches = row => (!site || row.equipment?.site === site) && (!tag || row.machine === tag);
  const indexedLinkMatches = row => equipmentMatches(row) && matchesSearch(
    row.part?.nom, row.part?.reference, row.nom, row.reference, row.machine, row.equipment?.designation, row.wo
  );
  const links = stock?.showMachines ? data.links.filter(indexedLinkMatches) : [];
  const history = stock?.showHistory ? data.history.filter(indexedLinkMatches) : [];
  const matchingParts = new Set([...links, ...history].filter(row => row.part).map(row => String(row.part.id)));
  const rows = activeView === "catalog"
    ? data.parts.filter(row => (!status || (status === "active") === Boolean(row.actif)) &&
      (site || tag ? matchingParts.has(String(row.id))
        : matchesSearch(row.reference, row.nom, row.description) || matchingParts.has(String(row.id))))
    : (activeView === "machines" ? links : history).filter(row => !partId || String(row.part?.id) === partId);
  const state = referenceState(loading, error, stock);
  const columns = activeView === "catalog" ? catalogColumns : activeView === "machines" ? machineColumns : historyColumns;

  function changeView(id, selected = null) {
    setView(id);
    setPart(selected);
    setPage(0);
  }

  function applyFilter(setter, value) {
    setPage(0);
    setter(value);
  }

  function renderCell(row, key) {
    if (key === "actif") return <span className={row.actif ? "stock-ref-active" : "stock-ref-inactive"}>
      {row.actif ? "Actif" : "Inactif"}
    </span>;
    if (key === "machine") {
      if (!row.machine) return noValue;
      if (!row.equipment || !onOpenEquipment) return row.machine;
      return <button className="stock-link" type="button" onClick={() => onOpenEquipment(row.machine)}>{row.machine}</button>;
    }
    if (key === "location") return [row.equipment?.site, row.equipment?.localisation].filter(Boolean).join(" · ") || noValue;
    if (key === "date_utilisation") return formatDate(row.date_utilisation, locale);
    if (key === "quantite") return Number.isFinite(Number(row.quantite)) && row.quantite != null
      ? Number(row.quantite).toLocaleString(locale) : noValue;
    if (key === "nom" || key === "reference") return row[key] || row.part?.[key] || noValue;
    return row[key] || noValue;
  }

  return <div className="stock-reference">
    <section className="stock-pro-card">
      <div className="stock-pro-card-head">
        <div className="stock-reference-heading">
          <h4>Référentiel des pièces Engineering</h4>
          <p>Références, équipements compatibles et consommations enregistrées dans Engineering.</p>
        </div>
        <div className="stock-reference-actions">
          <Refresh loading={loading} onReload={onReload} />
          {onOpenSimulation && <button type="button" className="secondary stock-button" onClick={onOpenSimulation}>
            <FlaskConical size={16} aria-hidden="true" /> Catalogue d’essai
          </button>}
        </div>
      </div>
      {state ? <p className={state.error ? "formError" : undefined} role={state.error ? "alert" : "status"}>{state.text}</p> : <>
        <nav className="stock-pro-tabs stock-reference-tabs" aria-label="Vues du référentiel de pièces">
          {available.map(([id, label, Icon]) => <button type="button" key={id} className="secondary stock-button"
            aria-current={activeView === id ? "page" : undefined} onClick={() => changeView(id)}>
            <Icon size={16} aria-hidden="true" /> {label}
          </button>)}
        </nav>
        <div className="stock-pro-fields">
          <SearchFilter label="Rechercher une pièce" value={query} placeholder="Référence, désignation, équipement ou WO"
            onChange={value => applyFilter(setQuery, value)} />
          {activeView === "catalog" && <FilterSelect label="Statut" value={status} onChange={value => applyFilter(setStatus, value)}>
            <option value="">Tous les statuts</option><option value="active">Actif</option><option value="inactive">Inactif</option>
          </FilterSelect>}
          {stock.showMachines && <>
            <FilterSelect label="Site" value={site} onChange={value => {applyFilter(setSite, value);setTag("");}}>
              <option value="">Tous les sites</option>
              {uniqueSites(data.machines, locale).map(value => <option key={value} value={value}>{value}</option>)}
            </FilterSelect>
            <FilterSelect label="Équipement" value={tag} onChange={value => applyFilter(setTag, value)}>
              <option value="">Tous les équipements</option>
              {siteMachines.map(machine => <option key={machine.tag} value={machine.tag}>
                {[machine.tag, machine.designation].filter(Boolean).join(" · ")}
              </option>)}
            </FilterSelect>
          </>}
        </div>
        {activeView !== "catalog" && part && <div className="stock-reference-actions">
          <strong data-i18n-skip>{[part.reference, part.nom].filter(Boolean).join(" · ")}</strong>
          <button type="button" className="secondary stock-button" onClick={() => changeView(activeView)}>
            <X size={16} aria-hidden="true" /> Retirer le filtre pièce
          </button>
        </div>}
        <p className="stock-reference-count" role="status">{rows.length.toLocaleString(locale)} <span>résultat(s)</span></p>
        <StockGrid columns={columns} rows={rows} rowKey={row => row.id} page={page} setPage={setPage} renderCell={renderCell}
          actions={activeView === "catalog" && (stock.showMachines || stock.showHistory) ? row => <>
            {stock.showMachines && <button type="button" className="secondary" onClick={() => changeView("machines", row)}>Machines</button>}
            {stock.showHistory && <button type="button" className="secondary" onClick={() => changeView("history", row)}>Consommations</button>}
          </> : undefined}
        />
      </>}
    </section>
  </div>;
}

function locationsForMachines(machines, locale) {
  const locations = new Map();
  for (const machine of machines) {
    const key = JSON.stringify([machine.site, machine.code]);
    if (!locations.has(key)) locations.set(key, {key, site: machine.site, localisation: machine.localisation, machines: 0});
    locations.get(key).machines += 1;
  }
  return [...locations.values()].sort((a, b) => a.site.localeCompare(b.site, locale) ||
    a.localisation.localeCompare(b.localisation, locale));
}

export function StockProOrganization({stock, loading, error, onReload, onOpenPeople, locale = "fr-FR"}) {
  const data = useMemo(() => (stock?.showMachines ? stock.machines || [] : []).map(machine =>
    ({...machine, ...equipmentLocation(machine)})), [stock]);
  const [site, setSite] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const state = referenceState(loading, error, stock);
  const organisations = useMemo(() => locationsForMachines(data, locale), [data, locale]);
  const sites = uniqueSites(data, locale);
  const rows = organisations.filter(row => (!site || row.site === site)
    && normAccess([row.site, row.localisation].join(" ")).includes(normAccess(query)));

  return <div className="stock-reference">
    <section className="stock-pro-card">
      <div className="stock-pro-card-head">
        <div className="stock-reference-heading">
          <h4>Organisation Engineering</h4>
          <p>Sites et localisations des équipements accessibles à ton compte.</p>
        </div>
        <div className="stock-reference-actions">
          <Refresh loading={loading} onReload={onReload} />
          {onOpenPeople && <button type="button" className="secondary stock-button" onClick={onOpenPeople}>
            Utilisateurs et affectations <ArrowUpRight size={16} aria-hidden="true" />
          </button>}
        </div>
      </div>
      {state ? <p className={state.error ? "formError" : undefined} role={state.error ? "alert" : "status"}>{state.text}</p>
        : !stock.showMachines ? <p>La consultation des équipements est nécessaire pour afficher leurs localisations.</p>
        : <>
          <dl className="stock-reference-summary">
            <div><dt><MapPin size={16} aria-hidden="true" /> Sites accessibles</dt><dd>{sites.length.toLocaleString(locale)}</dd></div>
            <div><dt>Localisations renseignées</dt><dd>{organisations.filter(row => row.localisation).length.toLocaleString(locale)}</dd></div>
            <div><dt>Équipements accessibles</dt><dd>{data.length.toLocaleString(locale)}</dd></div>
          </dl>
          <div className="stock-pro-fields">
            <SearchFilter label="Rechercher une localisation" value={query} placeholder="Site ou localisation"
              onChange={value => {setQuery(value);setPage(0);}} />
            <FilterSelect label="Site" value={site} onChange={value => {setSite(value);setPage(0);}}>
              <option value="">Tous les sites</option>
              {sites.map(value => <option key={value} value={value}>{value}</option>)}
            </FilterSelect>
          </div>
          <StockGrid columns={organizationColumns} rows={rows} page={page} setPage={setPage} rowKey={row => row.key}
            renderCell={(row, field) => field === "machines" ? row.machines.toLocaleString(locale) : row[field] || noValue} />
        </>}
    </section>
  </div>;
}
