import React, { useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { applyDemoAction, createStockProDemo, documentTotal, today } from "./stockProModel.js";
import { navigation, pageTitles, recordPages } from "./stockProPages.js";
import { money, recordName, StockGrid, StockRecordForm, StockRecords } from "./StockProRecords.jsx";
import { StockFiles, StockGuide, StockLinks, StockMap, StockMobile, StockOverview, StockProjectTimeline, StockScanner } from "./StockProViews.jsx";
import "./stockProWorkspace.css";

const projectPages = [["projects", "Projets"], ["tasks", "Tâches et échéances"], ["timeline", "Planning Gantt"],
  ["milestones", "Jalons"], ["risks", "Risques"], ["issues", "Incidents"], ["meetings", "Réunions"],
  ["projectDocuments", "Documents projet"], ["changeRequests", "Demandes de changement"], ["projectRoles", "Matrice RACI"],
  ["comments", "Commentaires"], ["dependencies", "Dépendances"], ["projectReports", "Rapports projets"]];
const related = {
  ...Object.fromEntries(projectPages.map(([id]) => [id, projectPages])),
  organization: [["sites", "Sites"], ["teams", "Services"], ["assignments", "Affectations"]],
  sites: [["sites", "Sites"], ["teams", "Services"], ["assignments", "Affectations"]],
  teams: [["sites", "Sites"], ["teams", "Services"], ["assignments", "Affectations"]],
  assignments: [["sites", "Sites"], ["teams", "Services"], ["assignments", "Affectations"]],
  equipment: [["equipment", "Équipements"], ["compatibility", "Compatibilités article–équipement"]],
  compatibility: [["equipment", "Équipements"], ["compatibility", "Compatibilités article–équipement"]]
};
const heading = {...pageTitles, ...Object.fromEntries(projectPages), sites: "Sites", teams: "Services",
  assignments: "Affectations", compatibility: "Compatibilités article–équipement"};
const groupForChild = {...Object.fromEntries(projectPages.map(([id]) => [id, "projects"])), sites: "organization", teams: "organization",
  assignments: "organization", compatibility: "equipment"};
const operation = () => ({operationId: crypto.randomUUID(), date: today()});

function readSession(key) {
  const initial = createStockProDemo();
  try {
    const data = JSON.parse(sessionStorage.getItem(key));
    const allowed = Object.keys(initial).every(field => Array.isArray(initial[field])
      ? Array.isArray(data?.[field]) : data?.[field] && typeof data[field] === "object");
    return allowed ? data : initial;
  } catch {
    return initial;
  }
}

function printDocument(kind, row, data, locale) {
  const target = window.open("", "_blank", "popup");
  if (!target) throw new Error("Autorisez l’ouverture de la fenêtre d’impression.");
  target.opener = null;
  const doc = target.document;
  const title = (kind === "sales" ? "Facture de vente" : "Bon d’achat") + " · " + row.reference;
  doc.title = title;
  const append = (tag, text) => {
    const node = doc.createElement(tag);
    node.textContent = text;
    doc.body.append(node);
  };
  append("h1", title);
  append("p", "Document d’essai · " + data.settings.company + " · " + row.date);
  append("p", kind === "sales" ? recordName(data, "customers", row.customer) : recordName(data, "suppliers", row.supplier));
  append("p", recordName(data, "warehouses", row.warehouse) + " · " + row.status);
  for (const line of row.lines) append("p", recordName(data, "items", line.item) + " · " + line.qty + " × " + money(line.price, data, locale));
  append("h2", "Total " + money(documentTotal(row), data, locale));
  target.requestAnimationFrame(() => target.print());
}

export default function StockProWorkspace({userId, language, goBack}) {
  const key = "engineering.stock-pro.demo.v1:" + userId;
  const [data, setData] = useState(() => readSession(key));
  const [screen, setScreen] = useState({id: "dashboard", query: ""});
  const [message, setMessage] = useState("");
  const [alert, setAlert] = useState("");
  const [activityPage, setActivityPage] = useState(0);
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const page = screen.id;
  const rootPage = groupForChild[page] || page;

  const navigate = (id, query = "") => {
    if (!Object.hasOwn(heading, id)) return;
    setScreen({id, query});
    setMessage("");
    setAlert("");
  };
  const persist = (next, label) => {
    setData(next);
    try {sessionStorage.setItem(key, JSON.stringify(next));} catch {}
    setMessage(label);
    setAlert("");
  };
  const save = (kind, input, id) => persist(applyDemoAction(data, {
    type: "save", kind, input, id, ...operation()
  }), "Enregistrement d’essai sauvegardé.");
  const transition = (kind, id, action) => persist(applyDemoAction(data, {
    type: "transition", kind, id, action, ...operation()
  }), "Statut mis à jour.");
  const importItems = items => persist(items.reduce((next, input) => applyDemoAction(next, {
    type: "save", kind: "items", input, ...operation()
  }), data), "Articles d’essai importés.");
  const print = (kind, row) => {
    setAlert("");
    try {printDocument(kind, row, data, locale);} catch (failure) {setAlert(failure.message);}
  };

  function content() {
    if (page === "settings") return <StockRecordForm kind="settings" title="Préférences d’essai" data={data} initial={data.settings}
      onSave={input => save("settings", input)} />;
    if (recordPages[page]) return <StockRecords key={page + "|" + screen.query} kind={page} data={data}
      locale={locale} initialQuery={screen.query} onSave={save} onTransition={transition} onPrint={print} />;
    if (["dashboard", "control", "reports"].includes(page)) return <StockOverview key={page} kind={page} data={data} locale={locale} navigate={navigate} />;
    if (page === "map") return <StockMap data={data} navigate={navigate} />;
    if (page === "mobile") return <StockMobile data={data} navigate={navigate} />;
    if (page === "scanner") return <StockScanner data={data} navigate={navigate} />;
    if (page === "assistant") return <StockGuide navigate={navigate} />;
    if (page === "timeline" || page === "projectReports") return <StockProjectTimeline key={page} data={data} locale={locale} kind={page} />;
    if (page === "files") return <StockFiles data={data} onImport={importItems} />;
    if (page === "organization") return <StockLinks navigate={navigate} pages={related.organization} />;
    return <div className="stock-pro-card">
      <div className="stock-pro-card-head"><h3>Journal des opérations d’essai</h3>
        <button type="button" className="secondary stock-button" onClick={() => {
          if (window.confirm("Réinitialiser les données fictives de cet onglet ?")) {
            setActivityPage(0);
            persist(createStockProDemo(), "Données d’essai réinitialisées.");
          }
        }}><RotateCcw size={16} /> Réinitialiser l’essai</button></div>
      <StockGrid columns={[["date", "Date"], ["module", "Module"], ["action", "Action"]]}
        rows={data.activity} rowKey={row => row.id} renderCell={(row, kind) => row[kind]}
        page={activityPage} setPage={setActivityPage} />
    </div>;
  }

  return <section className="stock-pro" aria-labelledby="stock-pro-title">
    <header className="pageTitle stock-pro-heading">
      <div><h2 id="stock-pro-title">Gestion Stock Pro</h2><p>Stock et Magasin</p></div>
      <button type="button" className="secondary stock-button" onClick={goBack}><ArrowLeft size={17} /> Données Engineering</button>
    </header>
    <div className="stock-pro-demo">
      <strong>Mode essai</strong><span>Les opérations utilisent des données fictives conservées dans cet onglet.</span>
    </div>
    <div className="stock-pro-layout">
      <nav className="stock-pro-nav" aria-label="Sous-modules Gestion Stock Pro">
        {navigation.map(([label, screens]) => <div key={label} className="stock-pro-group">
          <h3>{label}</h3>
          {screens.map(([id, name]) => <button type="button" key={id} aria-current={rootPage === id ? "page" : undefined}
            onClick={() => navigate(id)}>{name}</button>)}
        </div>)}
      </nav>
      <label className="stock-pro-field stock-pro-picker">
        <span>Sous-module</span>
        <select aria-label="Sous-module" value={rootPage} onChange={event => navigate(event.target.value)}>
          {navigation.map(([label, screens]) => <optgroup label={label} key={label}>
            {screens.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </optgroup>)}
        </select>
      </label>
      <div className="stock-pro-content">
        <h3 className="stock-pro-subtitle">{heading[page]}</h3>
        {related[page] && page !== "organization" && <div className="stock-pro-tabs">
          {related[page].map(([id, label]) => <button type="button" className="secondary" key={id}
            aria-current={id === page ? "page" : undefined} onClick={() => navigate(id)}>{label}</button>)}
        </div>}
        {message && <p className="stock-pro-message" role="status">{message}</p>}
        {alert && <div className="formError" role="alert">{alert}</div>}
        {content()}
      </div>
    </div>
  </section>;
}
