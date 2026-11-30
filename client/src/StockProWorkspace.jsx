import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { applyDemoAction, createStockProDemo, today } from "./stockProModel.js";
import { navigation, pageTitles, recordPages } from "./stockProPages.js";
import { StockRecordForm, StockRecords } from "./StockProRecords.jsx";
import { StockLinks, StockMap, StockMobile, StockOverview, StockProjectTimeline, StockScanner } from "./StockProViews.jsx";
import StockEquipment, { useStockEquipment } from "./StockEquipment.jsx";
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
  scanner: [["mobile", "Assistant magasin mobile"], ["scanner", "Scanner"]],
  reservations: [["mobile", "Assistant magasin mobile"], ["reservations", "Réservations"]]
};
const heading = {...Object.fromEntries(projectPages), ...pageTitles, sites: "Sites", teams: "Services",
  assignments: "Affectations", scanner: "Scanner", reservations: "Réservations"};
const groupForChild = {...Object.fromEntries(projectPages.map(([id]) => [id, "projects"])), sites: "organization", teams: "organization",
  assignments: "organization", scanner: "mobile", reservations: "mobile"};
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

export default function StockProWorkspace({userId, language, goBack, api, initialEquipmentId, onClearEquipmentLink}) {
  const key = "engineering.stock-pro.demo.v1:" + userId;
  const [data, setData] = useState(() => readSession(key));
  const [screen, setScreen] = useState({id: initialEquipmentId ? "equipment" : "dashboard", query: ""});
  const [equipmentId, setEquipmentId] = useState(initialEquipmentId);
  const [message, setMessage] = useState("");
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const page = screen.id;
  const rootPage = groupForChild[page] || page;
  const inventory = useStockEquipment(api, ["equipment", "requests", "scanner"].includes(page));
  const workspaceData = {...data, equipment: inventory.equipment.map(row => ({id: row.id, name: row.designation, code: row.tag}))};

  const navigate = (id, query = "", selected = "") => {
    if (!Object.hasOwn(heading, id)) return;
    if (initialEquipmentId && (id !== "equipment" || selected !== initialEquipmentId)) onClearEquipmentLink();
    setEquipmentId(selected);
    setScreen({id, query});
    setMessage("");
  };
  const persist = (next, label) => {
    const demo = {...next, equipment: []};
    setData(demo);
    try {sessionStorage.setItem(key, JSON.stringify(demo));} catch {}
    setMessage(label);
  };
  const save = (kind, input, id) => persist(applyDemoAction(workspaceData, {
    type: "save", kind, input, id, ...operation()
  }), "Enregistrement d’essai sauvegardé.");
  const transition = (kind, id, action) => persist(applyDemoAction(data, {
    type: "transition", kind, id, action, ...operation()
  }), "Statut mis à jour.");

  function content() {
    if (page === "equipment") return <StockEquipment inventory={inventory} api={api} language={language} selectedId={equipmentId}
      onSelect={id => {if (!id) onClearEquipmentLink();setEquipmentId(id);}} />;
    if (page === "settings") return <StockRecordForm kind="settings" title="Préférences d’essai" data={data} initial={data.settings}
      onSave={input => save("settings", input)} />;
    if (recordPages[page]) return <>
      {page === "requests" && inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
      <StockRecords key={page + "|" + screen.query} kind={page} data={workspaceData}
        locale={locale} initialQuery={screen.query} onSave={save} onTransition={transition} />
    </>;
    if (["dashboard", "control", "reports"].includes(page)) return <StockOverview key={page} kind={page} data={data} locale={locale} navigate={navigate} />;
    if (page === "map") return <StockMap data={data} navigate={navigate} />;
    if (page === "mobile") return <StockMobile data={data} navigate={navigate} />;
    if (page === "scanner") return <StockScanner data={workspaceData} navigate={navigate} inventory={inventory} />;
    if (page === "timeline" || page === "projectReports") return <StockProjectTimeline key={page} data={data} locale={locale} kind={page} />;
    if (page === "organization") return <StockLinks navigate={navigate} pages={related.organization} />;
    return null;
  }

  return <section className="stock-pro" aria-labelledby="stock-pro-title">
    <header className="pageTitle stock-pro-heading">
      <div><h2 id="stock-pro-title">Gestion Stock Pro</h2><p>Stock et Magasin</p></div>
      <button type="button" className="secondary stock-button" onClick={goBack}><ArrowLeft size={17} /> Données Engineering</button>
    </header>
    <div className="stock-pro-demo">
      <strong>Mode essai</strong><span>Les équipements et leurs dossiers proviennent d’Engineering. Les opérations de magasin sont simulées dans cet onglet.</span>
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
        {content()}
      </div>
    </div>
  </section>;
}
