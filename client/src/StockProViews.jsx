import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Barcode, Download, Package, Search } from "lucide-react";
import { normAccess } from "./accessPolicy.js";
import { documentTotal, stockBalances, today, warehouseSummary } from "./stockProModel.js";
import { navigation, pageTitles } from "./stockProPages.js";
import { money, recordName, StockGrid } from "./StockProRecords.jsx";

const number = (value, locale) => Number(value).toLocaleString(locale, {maximumFractionDigits: 3});

export function StockLinks({pages, navigate}) {
  return <div className="stock-pro-links">{pages.map(([id, label]) => <button type="button" key={id} onClick={() => navigate(id)}>
    <span>{label}</span><ArrowUpRight size={17} aria-hidden="true" />
  </button>)}</div>;
}

export function StockOverview({data, locale, navigate, kind}) {
  const [warehouse, setWarehouse] = useState("");
  const [page, setPage] = useState(0);
  const summary = warehouseSummary(data);
  const dueLots = data.lots.filter(lot => lot.expiry && lot.expiry <= today());
  const displayed = summary.balances.filter(row => !warehouse || row.warehouse === warehouse);
  const columns = [["item", "Article"], ["warehouse", "Magasin"], ["onHand", "Stock physique"], ["reserved", "Réservé"], ["available", "Disponible"]];
  const links = [["items", "Articles actifs", number(summary.active, locale)], ["warehouses", "Magasins", number(data.warehouses.length, locale)],
    ["requests", "Demandes en attente", number(summary.pending, locale)], ["reports", "Valeur estimée", money(summary.value, data, locale)]];
  if (kind === "reports") links.splice(0, 4, ["payments", "À encaisser", money(summary.receivable, data, locale)],
    ["payments", "À régler", money(summary.payable, data, locale)], ["expenses", "Dépenses", money(summary.spending, data, locale)],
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
        <div className="stock-pro-card-head"><h3>Lots arrivés à échéance</h3><button type="button" className="stock-link" onClick={() => navigate("lots")}>Voir les lots</button></div>
        {dueLots.length ? <ul>{dueLots.slice(0, 8).map(row => <li key={row.id}><span>{row.reference}</span><span>{row.expiry}</span></li>)}</ul>
          : <p>Aucun lot arrivé à échéance.</p>}
      </div>
    </div>}
    {kind === "control" && <StockLinks navigate={navigate} pages={[
      ["requests", "Demandes de pièces"], ["counts", "Comptages en cours"], ["transfers", "Transferts"], ["reservations", "Réservations"]
    ]} />}
    {kind === "reports" && <StockFinancialReport data={data} locale={locale} />}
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

function StockFinancialReport({data, locale}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const inRange = row => (!from || row.date >= from) && (!to || row.date <= to);
  const total = (rows, amount) => rows.filter(inRange).reduce((sum, row) => sum + amount(row), 0);
  const lines = [
    ["Ventes facturées", total(data.sales.filter(row => row.status === "Facturée"), documentTotal)],
    ["Achats réceptionnés", total(data.purchases.filter(row => row.status === "Réceptionné"), documentTotal)],
    ["Dépenses", total(data.expenses, row => row.amount)]
  ];
  const max = Math.max(1, ...lines.map(([, amount]) => amount));
  return <div className="stock-pro-card">
    <div className="stock-pro-card-head"><h3>Activité sur la période</h3>
      <button type="button" className="secondary stock-button" onClick={() => downloadCsv("rapport-stock-essai.csv", ["Indicateur", "Montant", "Devise"],
        lines.map(([label, amount]) => [label, amount.toFixed(2), data.settings.currency]))}>Exporter le rapport</button>
    </div>
    <div className="stock-pro-fields">
      <label className="stock-pro-field"><span>Date début</span><input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
      <label className="stock-pro-field"><span>Date fin</span><input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
    </div>
    <div className="stock-pro-chart">{lines.map(([label, amount]) => <div key={label}>
      <div><span>{label}</span><strong>{money(amount, data, locale)}</strong></div>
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
        <li key={row.id}>{row.reference} · {recordName(data, "items", row.item)} · {row.status}</li>)}</ul>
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
  const reports = data.projects.filter(row => !project || row.id === project).map(row => ({
    id: row.id, title: row.name, due: row.due,
    done: tasks.filter(task => task.project === row.id && task.status === "Terminé").length,
    open: tasks.filter(task => task.project === row.id && task.status !== "Terminé").length
  }));
  return <div className="stock-pro-card">
    <label className="stock-pro-field"><span>Projet</span><select value={project} onChange={event => {setProject(event.target.value);setPage(0);}}>
      <option value="">Tous les projets</option>
      {data.projects.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    {kind === "projectReports" ? <StockGrid columns={columns} rows={reports} rowKey={row => row.id}
      renderCell={(row, value) => value === "due" ? label(toTime(row.due)) : row[value]} page={page} setPage={setPage} /> :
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

export function StockScanner({data, navigate}) {
  const [code, setCode] = useState("");
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const video = useRef(null);
  const supported = Boolean(window.BarcodeDetector && navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!active || !supported) return;
    let stream, timer, stopped = false;
    async function start() {
      try {
        const detector = new window.BarcodeDetector();
        stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}}});
        if (stopped) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        async function detect() {
          if (stopped) return;
          let result = [];
          try { result = await detector.detect(video.current); } catch {}
          if (stopped) return;
          const value = result[0]?.rawValue;
          if (value) {setCode(value);setActive(false);}
          else timer = window.setTimeout(detect, 250);
        }
        detect();
      } catch {
        if (!stopped) {
          setError("Caméra indisponible. Saisissez le code directement.");
          setActive(false);
        }
      }
    }
    start();
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [active, supported]);

  const search = event => {
    event.preventDefault();
    setError("");
    const value = normAccess(code);
    if (!value) return;
    const item = data.items.find(row => [row.barcode, row.code].map(normAccess).includes(value));
    const machine = data.equipment.find(row => normAccess(row.code) === value);
    if (item) navigate("items", item.code);
    else if (machine) navigate("equipment", machine.code);
    else setError("Aucun article ou équipement d’essai ne correspond à ce code.");
  };

  return <div className="stock-pro-card">
    {error && <div className="formError" role="alert">{error}</div>}
    <form className="stock-pro-toolbar" onSubmit={search}>
      <label className="stock-pro-field"><span>Code-barres, référence ou tag</span>
        <input value={code} onChange={event => setCode(event.target.value)} required /></label>
      <button type="submit" className="primary stock-button"><Search size={17} /> Rechercher</button>
      {supported && <button type="button" className="secondary stock-button" onClick={() => setActive(value => !value)}>
        <Barcode size={18} /> {active ? "Arrêter la caméra" : "Ouvrir la caméra"}
      </button>}
    </form>
    {active && <video className="stock-pro-video" ref={video} muted playsInline />}
    {!supported && <p>La saisie manuelle et les lecteurs USB sont disponibles sur cet appareil.</p>}
  </div>;
}

export function StockGuide({navigate}) {
  const [query, setQuery] = useState("");
  const tasks = [
    ["movements", "Enregistrer une entrée ou une sortie de stock"], ["transfers", "Déplacer du stock entre deux magasins"],
    ["counts", "Comparer le comptage et le stock théorique"], ["requests", "Approuver et distribuer une demande de pièces"],
    ["purchases", "Réceptionner une commande d’achat"], ["sales", "Facturer une vente et sortir le stock"],
    ["payments", "Enregistrer un règlement"], ["reports", "Consulter la valorisation et les soldes"],
    ["scanner", "Retrouver un équipement par code-barres"], ["map", "Voir les emplacements d’un magasin"]
  ];
  const all = query ? [...tasks, ...navigation.flatMap(([, pages]) => pages)] : tasks;
  const found = all.filter(([id, label]) => normAccess(label + " " + pageTitles[id]).includes(normAccess(query)));
  return <div className="stock-pro-card">
    <label className="stock-pro-field"><span>Rechercher une opération</span>
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Inventaire, commande, réservation…" />
    </label>
    {found.length ? <StockLinks pages={found.slice(0, 14)} navigate={navigate} />
      : <p>Aucune opération trouvée.</p>}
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

const itemColumns = ["Code", "Nom", "Catégorie", "Unité", "Stock minimum", "Coût", "Prix", "Code-barres"];
function parseCsv(text) {
  const records = [];
  let record = [], value = "", quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let cursor = 0; cursor < source.length; cursor++) {
    const symbol = source[cursor];
    if (symbol === '"') {
      if (quoted && source[cursor + 1] === '"') {value += '"';cursor++;}
      else quoted = !quoted;
    } else if (!quoted && (symbol === ";" || symbol === "\n")) {
      record.push(value.trim());
      value = "";
      if (symbol === "\n") {records.push(record);record = [];}
    } else value += symbol;
  }
  if (quoted) throw new Error("Le fichier CSV contient un champ entre guillemets inachevé.");
  if (record.length || value.trim()) records.push([...record, value.trim()]);
  return records.filter(row => row.some(Boolean));
}

export function StockFiles({data, onImport}) {
  const [error, setError] = useState("");
  const [batch, setBatch] = useState([]);
  async function load(file) {
    if (!file) return;
    setError("");
    setBatch([]);
    try {
      if (file.size > 200_000) throw new Error("Le fichier dépasse la taille autorisée pour l’essai.");
      const [header, ...records] = parseCsv(await file.text());
      if (!header || itemColumns.some((column, index) => normAccess(column) !== normAccess(header[index]))) {
        throw new Error("Les colonnes doivent suivre le modèle CSV téléchargeable.");
      }
      if (records.length < 1 || records.length > 300) throw new Error("Le fichier doit comporter de 1 à 300 articles.");
      setBatch(records.map(([code, name, categoryName, unit, min, cost, price, barcode], index) => {
        const category = data.categories.find(row => normAccess(row.name) === normAccess(categoryName));
        if (!code || !name || !category || !["pièce", "kg", "m", "l", "carton"].includes(unit)) {
          throw new Error("Vérifiez les champs ou la catégorie sur la ligne " + (index + 2) + ".");
        }
        const amounts = [min, cost, price].map(value => Number(String(value || "0").replace(",", ".")));
        if (amounts.some(value => !Number.isFinite(value) || value < 0)) throw new Error("Valeur numérique invalide sur la ligne " + (index + 2) + ".");
        return {code, name, category: category.id, unit, min: amounts[0], cost: amounts[1], price: amounts[2], barcode: barcode || "", status: "Actif"};
      }));
    } catch (failure) {setError(failure.message);}
  }

  const importBatch = () => {
    setError("");
    try {onImport(batch);setBatch([]);} catch (failure) {setError(failure.message);}
  };
  const exportItems = () => downloadCsv("articles-essai.csv", itemColumns, data.items.map(row => [
    row.code, row.name, recordName(data, "categories", row.category), row.unit, row.min, row.cost, row.price, row.barcode
  ]));
  const exportMovements = () => downloadCsv("mouvements-essai.csv", ["Date", "Type", "Référence", "Article", "Magasin", "Quantité"],
    data.movements.map(row => [row.date, row.type, row.reference, recordName(data, "items", row.item), recordName(data, "warehouses", row.warehouse), row.qty]));
  const exportStock = () => downloadCsv("disponibilite-essai.csv", ["Article", "Magasin", "Stock physique", "Réservé", "Disponible"],
    [...stockBalances(data).values()].map(row => [recordName(data, "items", row.item), recordName(data, "warehouses", row.warehouse), row.onHand, row.reserved, row.available]));
  return <>
    <div className="stock-pro-card">
      <h3>Exporter les données d’essai</h3>
      <div className="stock-pro-links">{[["Catalogue CSV", exportItems], ["Mouvements CSV", exportMovements], ["Disponibilité CSV", exportStock]]
        .map(([label, action]) => <button type="button" key={label} onClick={action}><span>{label}</span><Download size={17} /></button>)}</div>
    </div>
    <div className="stock-pro-card">
      <div className="stock-pro-card-head"><h3>Importer des articles d’essai</h3>
        <button type="button" className="secondary stock-button" onClick={() =>
          downloadCsv("modele-articles.csv", itemColumns, [["REF-2001", "Article d’essai", "Hydraulique", "pièce", 2, 200, 300, "100003"]])}>Télécharger le modèle</button>
      </div>
      {error && <div className="formError" role="alert">{error}</div>}
      <label className="stock-pro-field"><span>Fichier CSV</span>
        <input type="file" accept=".csv,text/csv" onChange={event => {load(event.target.files[0]);event.target.value = "";}} /></label>
      {!!batch.length && <div className="stock-pro-import-review">
        <span>{batch.length} article(s) prêt(s) à importer</span>
        <button type="button" className="primary stock-button" onClick={importBatch}>Confirmer l’import</button>
      </div>}
    </div>
  </>;
}
