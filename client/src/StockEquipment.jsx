import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, FileDown, Printer, Search } from "lucide-react";
import qrcode from "qrcode-generator";
import { normAccess } from "./accessPolicy.js";
import { localisationLabel, localisationSite } from "./locationModel.js";
import { stockEquipmentUrl } from "./stockEquipmentLink.js";
import { StockGrid } from "./StockProRecords.jsx";
import "./stockProWorkspace.css";
import "./stockEquipment.css";

const testOrigin = "https://engineering-apk-test-essais.vercel.app";
const equipmentSite = row => row.site || (row.unite && localisationSite(row.unite));
const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
const display = value => value == null || value === "" ? "—" : String(value);

export function useStockEquipment(api, enabled) {
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api("/api/stock/equipment", {signal: controller.signal}).then(rows => {
      if (!controller.signal.aborted) setEquipment(rows);
    }).catch(failure => {
      if (!controller.signal.aborted) { setEquipment([]); setError(failure.message); }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, enabled, refresh]);
  return {equipment, loading, error, reload: () => setRefresh(value => value + 1)};
}

function qrLink(id) {
  const origin = ["localhost", "127.0.0.1"].includes(window.location.hostname) ? window.location.origin : testOrigin;
  return stockEquipmentUrl(origin, id);
}

function qrMatrix(value) {
  const matrix = qrcode(0, "M");
  matrix.addData(value, "Byte");
  matrix.make();
  const size = matrix.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (matrix.isDark(row, column)) path += "M" + (column + 4) + " " + (row + 4) + "h1v1h-1z";
    }
  }
  return {path, size: size + 8};
}

function EquipmentQr({url, tag}) {
  const {path, size} = useMemo(() => qrMatrix(url), [url]);
  return <svg role="img" aria-label={"Code QR · " + tag} xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 " + size + " " + size}
    shapeRendering="crispEdges" className="stock-equipment-qr">
    <rect width={size} height={size} fill="#fff" />
    <path d={path} fill="#000" />
  </svg>;
}

function formatDate(value, locale) {
  const day = String(value || "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  return day ? new Date(day + "T00:00:00Z").toLocaleDateString(locale, {timeZone: "UTC"}) : display(value);
}

function equipmentFields(machine, locale) {
  return [
    ["Site", equipmentSite(machine)],
    ["Localisation", localisationLabel(machine.unite)],
    ["Département", machine.departement],
    ["Zone", machine.zone],
    ["Groupe", machine.groupe],
    ["Marque", machine.marque],
    ["Modèle", machine.modele],
    ["Numéro de série", machine.numero_serie],
    ["Mise en service", formatDate(machine.date_mise_service, locale)],
    ["Date de création", formatDate(machine.date_creation, locale)],
    ["Statut", machine.actif == null ? "—" : Number(machine.actif) ? "Actif" : "Inactif"],
    ["Commentaire", machine.commentaire]
  ];
}

function dossierTables(data, locale) {
  const date = value => formatDate(value, locale);
  return [
    {
      title: "Pièces compatibles", columns: ["Référence", "Pièce"],
      records: data.parts.map(row => [row.id, row.reference, row.nom])
    },
    ...(data.showHistory ? [{
      title: "Consommations de pièces", columns: ["Date", "WO", "Référence", "Pièce", "Quantité"],
      records: data.consommations.map(row => [row.id, date(row.date_utilisation), row.wo, row.reference, row.nom, row.quantite])
    }, {
      title: "Historique des pannes", columns: ["Date", "WO", "Problème", "Statut", "Arrêt (min)"],
      records: data.pannes.map(row => [row.id, date(row.date_panne), row.wo, row.probleme, row.statut, row.downtime])
    }] : []),
    ...(data.showPM ? [{
      title: "Maintenance préventive planifiée", columns: ["Date prévue", "Fréquence", "Statut"],
      records: data.planned.map(row => [row.id, date(row.date_prevue), row.frequence, row.statut])
    }, {
      title: "Maintenance préventive réalisée", columns: ["Date de réalisation", "Statut", "Arrêt (min)"],
      records: data.completed.map(row => [row.id, date(row.date_fin), row.statut, row.downtime])
    }] : [])
  ];
}

function printEquipment(rows, dossier, locale) {
  const child = window.open("", "_blank", "popup");
  if (!child) throw new Error("Autorisez l’ouverture de la fenêtre d’impression.");
  child.opener = null;
  const doc = child.document;
  const make = (tag, value, parent) => {
    const element = doc.createElement(tag);
    if (value != null) element.textContent = value;
    parent.append(element);
    return element;
  };
  doc.title = dossier ? "Dossier • " + dossier.machine.tag : "Étiquettes QR équipements";
  doc.documentElement.lang = locale === "en-GB" ? "en" : "fr";
  make("style", `
    @page{size:A4;margin:12mm}body{font:12px system-ui;color:#132943;margin:0}h1{font-size:23px;margin:0 0 4px}
    h2{font-size:16px;margin-top:16px}h3,p{margin:3px 0}svg{width:36mm;height:36mm}strong{overflow-wrap:anywhere}
    .labels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5mm}.label{border:1px solid #193f61;text-align:center;padding:4mm;break-inside:avoid}
    .information{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:10px;border:1px solid #98a9bb}
    .information small,.information strong{display:block}.information strong{white-space:pre-wrap}
    table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #9dacbb;padding:4px;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}`, doc.head);
  const labels = make("div", null, doc.body);
  labels.className = "labels";
  for (const row of rows) {
    const label = make("article", null, labels);
    label.className = "label";
    const {path, size} = qrMatrix(qrLink(row.id));
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    svg.setAttribute("shape-rendering", "crispEdges");
    const shape = doc.createElementNS(svg.namespaceURI, "path");
    shape.setAttribute("d", path);
    svg.append(shape);
    label.append(svg);
    make("h3", row.tag, label);
    make("p", row.designation || "", label);
    make("small", [equipmentSite(row), localisationLabel(row.unite)].filter(Boolean).join(" · "), label);
  }
  if (dossier) {
    const {machine} = dossier;
    const title = make("h1", "Dossier équipement · " + machine.tag, doc.body);
    doc.body.prepend(title);
    const fields = make("div", null, doc.body);
    fields.className = "information";
    for (const [key, value] of equipmentFields(machine, locale)) {
      const item = make("div", null, fields);
      make("small", key, item);
      make("strong", display(value), item);
    }
    for (const {title: heading, columns, records} of dossierTables(dossier, locale)) {
      make("h2", heading, doc.body);
      if (!records.length) {
        make("p", "Aucun enregistrement.", doc.body);
        continue;
      }
      const table = make("table", null, doc.body);
      const headers = make("tr", null, make("thead", null, table));
      columns.forEach(column => make("th", column, headers));
      const body = make("tbody", null, table);
      for (const [, ...values] of records) {
        const row = make("tr", null, body);
        values.forEach(value => make("td", display(value), row));
      }
    }
  }
  child.requestAnimationFrame(() => child.print());
}

function EquipmentTable({title, columns, records}) {
  const [page, setPage] = useState(0);
  return <section className="stock-pro-card">
    <h4>{title}</h4>
    <StockGrid columns={columns.map((name, index) => [index + 1, name])}
      rows={records} rowKey={row => row[0]} renderCell={(row, index) => display(row[index])} page={page} setPage={setPage} />
  </section>;
}

function EquipmentDossier({id, api, locale, onBack}) {
  const [data, setData] = useState(null);
  const [failure, setFailure] = useState("");
  const [printError, setPrintError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/api/stock/equipment/" + id, {signal: controller.signal}).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(error => {
      if (!controller.signal.aborted) setFailure(error.message);
    });
    return () => controller.abort();
  }, [api, id]);
  const print = dossier => {
    setPrintError("");
    try {printEquipment([data.machine], dossier, locale);} catch (error) {setPrintError(error.message);}
  };
  return <div className="stock-equipment-dossier">
    <div><button type="button" className="secondary stock-button" onClick={onBack}><ArrowLeft size={16} /> Retour aux équipements</button></div>
    {failure && <p className="formError" role="alert">{failure}</p>}
    {!data && !failure && <p role="status">Chargement…</p>}
    {data && <>
      <section className="stock-pro-card stock-equipment-hero" aria-labelledby="stock-equipment-name">
        <div className="stock-equipment-identity">
          <p>Dossier équipement</p>
          <h3 id="stock-equipment-name" data-i18n-skip>{data.machine.designation || data.machine.tag}</h3>
          <strong data-i18n-skip>{data.machine.tag}</strong>
          <div className="stock-equipment-actions">
            <button type="button" className="primary stock-button" onClick={() => print(data)}><FileDown size={16} /> Dossier PDF</button>
            <button type="button" className="secondary stock-button" onClick={() => print(null)}><Printer size={16} /> Imprimer l’étiquette QR</button>
          </div>
        </div>
        <a className="stock-equipment-qr-link" href={qrLink(id)} aria-label="Lien direct du dossier équipement">
          <EquipmentQr url={qrLink(id)} tag={data.machine.tag} />
          <span><ExternalLink size={14} /> Lien direct</span>
        </a>
      </section>
      {printError && <p className="formError" role="alert">{printError}</p>}
      <section className="stock-pro-card">
        <h4>Informations techniques</h4>
        <dl className="stock-equipment-fields">{equipmentFields(data.machine, locale).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd data-i18n-skip>{display(value)}</dd></div>)}</dl>
      </section>
      {dossierTables(data, locale).map(table => <EquipmentTable key={table.title} {...table} />)}
    </>}
  </div>;
}

export default function StockEquipment({inventory, api, selectedId, onSelect, language}) {
  const [site, setSite] = useState("");
  const [unit, setUnit] = useState("");
  const [department, setDepartment] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [labels, setLabels] = useState(new Set());
  const [printError, setPrintError] = useState("");
  const locale = language === "en" ? "en-GB" : "fr-FR";
  if (selectedId) return <EquipmentDossier key={selectedId} id={selectedId} api={api} locale={locale} onBack={() => onSelect("")} />;

  const basedOnSite = inventory.equipment.filter(row => !site || equipmentSite(row) === site);
  const basedOnUnit = basedOnSite.filter(row => !unit || row.unite === unit);
  const rows = basedOnUnit.filter(row => (!department || row.departement === department) &&
    normAccess([row.tag, row.designation, row.marque, row.modele, row.numero_serie].join(" ")).includes(normAccess(query)));
  const selection = inventory.equipment.filter(row => labels.has(row.id));
  const print = () => {
    setPrintError("");
    try {printEquipment(selection, null, locale);} catch (error) {setPrintError(error.message);}
  };
  const setLabel = (id, checked) => setLabels(current => {
    const next = new Set(current);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  });
  const columns = [["tag", "Tag"], ["designation", "Équipement"], ["site", "Site"], ["unite", "Localisation"], ["departement", "Département"]];
  return <div className="stock-equipment-dossier">
    <div className="stock-pro-card">
      <div className="stock-pro-card-head">
        <h4>Parc d’équipements Engineering</h4>
        <button type="button" className="secondary stock-button" disabled={inventory.loading} onClick={inventory.reload}>Actualiser</button>
      </div>
      <div className="stock-pro-fields">
        <label className="stock-pro-field"><span>Recherche</span><div className="stock-pro-search">
          <Search size={16} aria-hidden="true" /><input value={query} onChange={event => {setQuery(event.target.value);setPage(0);}} placeholder="Tag, désignation ou numéro de série" /></div></label>
        <label className="stock-pro-field"><span>Site</span><select aria-label="Site" value={site}
          onChange={event => {setSite(event.target.value);setUnit("");setDepartment("");setPage(0);}}>
          <option value="">Tous les sites</option>{unique(inventory.equipment.map(equipmentSite)).map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label className="stock-pro-field"><span>Localisation</span><select aria-label="Localisation" value={unit}
          onChange={event => {setUnit(event.target.value);setDepartment("");setPage(0);}}>
          <option value="">Toutes les localisations</option>{unique(basedOnSite.map(row => row.unite)).map(value => <option key={value} value={value}>{localisationLabel(value)}</option>)}
        </select></label>
        <label className="stock-pro-field"><span>Département</span><select aria-label="Département" value={department}
          onChange={event => {setDepartment(event.target.value);setPage(0);}}>
          <option value="">Tous les départements</option>{unique(basedOnUnit.map(row => row.departement)).map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>
    </div>
    {printError && <p className="formError" role="alert">{printError}</p>}
    {inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
    {inventory.loading && <p role="status">Chargement…</p>}
    {!inventory.loading && !inventory.error && <>
      <div className="stock-equipment-actions">
        <span>{rows.length} / {inventory.equipment.length} équipements</span>
        <button type="button" className="secondary stock-button" onClick={print} disabled={!selection.length}>
          <Printer size={16} /> Imprimer les QR {selection.length > 0 && "(" + selection.length + ")"}
        </button>
        {!!selection.length && <button type="button" className="stock-link" onClick={() => setLabels(new Set())}>Effacer la sélection</button>}
      </div>
      <StockGrid columns={columns} rows={rows} rowKey={row => row.id} page={page} setPage={setPage}
        renderCell={(row, key) => key === "site" ? display(equipmentSite(row)) : key === "unite" ? display(localisationLabel(row.unite)) : display(row[key])}
        actions={row => <>
          <input type="checkbox" aria-label={"Sélectionner le QR " + row.tag} checked={labels.has(row.id)}
            onChange={event => setLabel(row.id, event.target.checked)} />
          <button type="button" className="secondary" onClick={() => onSelect(row.id)} aria-label={"Ouvrir le dossier " + row.tag}>Dossier</button>
        </>} />
    </>}
  </div>;
}

export function LiveStockEquipment({api, selectedId, onSelect, onBack, language}) {
  const inventory = useStockEquipment(api, true);
  return <section aria-labelledby="stock-live-equipment">
    <header className="pageTitle stock-heading">
      <div><h2 id="stock-live-equipment">Équipements</h2><p>Stock et Magasin</p></div>
      <button type="button" className="secondary stock-button" onClick={onBack}><ArrowLeft size={16} /> Stock et Magasin</button>
    </header>
    <StockEquipment inventory={inventory} api={api} selectedId={selectedId} onSelect={onSelect} language={language} />
  </section>;
}
