import React, { useState } from "react";
import { ArrowLeft, ScanLine } from "lucide-react";
import { applyDemoAction, createStockProDemo, today, warehouseSummary } from "./stockProModel.js";
import { pageTitles, recordPages } from "./stockProPages.js";
import { StockRecords } from "./StockProRecords.jsx";
import { StockMap, StockMobile, StockOverview, StockProjectTimeline } from "./StockProViews.jsx";
import StockProNavigation from "./StockProNavigation.jsx";
import StockProScanner from "./StockProScanner.jsx";
import StockProPeople from "./StockProPeople.jsx";
import { StockProCatalog, StockProOrganization } from "./StockProReference.jsx";
import StockEquipment, { useStockEquipment } from "./StockEquipment.jsx";
import StockProSettings from "./StockProSettings.jsx";
import StockProjectTransfer from "./StockProjectTransfer.jsx";
import { mergeStockProjectReports } from "./stockProjectImport.js";
import { readStockSettings, saveStockSettings } from "./stockProSettings.js";
import { playStockNotificationSound, showStockBrowserNotification } from "./stockProNotifications.js";
import "./stockProWorkspace.css";

const projectGroups = [
  ["Portefeuille", [["projects", "Projets"], ["importProjects", "Import de projets"], ["projectReports", "Rapports projets"]]],
  ["Planification", [["tasks", "Tâches et échéances"], ["timeline", "Planning Gantt"], ["milestones", "Jalons"], ["dependencies", "Dépendances"]]],
  ["Suivi", [["risks", "Risques"], ["issues", "Incidents"], ["meetings", "Réunions"], ["comments", "Commentaires"]]],
  ["Gouvernance", [["projectDocuments", "Documents projet"], ["changeRequests", "Demandes de changement"], ["projectRoles", "Matrice RACI"]]]
];
const projectPages = projectGroups.flatMap(([, routes]) => routes);
const related = {
  scanner: [["mobile", "Assistant magasin mobile"], ["scanner", "Scanner"]],
  reservations: [["mobile", "Assistant magasin mobile"], ["reservations", "Réservations"]]
};
const heading = {...Object.fromEntries(projectPages), ...pageTitles, scanner: "Scanner", reservations: "Réservations"};
const groupForChild = {...Object.fromEntries(projectPages.map(([id]) => [id, "projects"])), scanner: "mobile", reservations: "mobile"};
const engineeringPages = new Set(["items", "equipment", "members", "organization", "scanner"]);
const operation = () => ({operationId: crypto.randomUUID(), date: today()});

function ProjectNavigation({page, navigate}) {
  return <nav className="stock-project-navigation" aria-label="Navigation des projets">
    <div className="stock-project-groups stock-pro-tabs">
      {projectGroups.map(([title, routes]) => <div key={title} className="stock-project-nav-group">
        <span>{title}</span>
        <div className="stock-pro-tabs">{routes.map(([id, name]) => <button key={id} type="button" className="secondary"
          aria-current={id === page ? "page" : undefined} onClick={() => navigate(id)}>{name}</button>)}</div>
      </div>)}
    </div>
    <label className="stock-project-mobile stock-pro-field">Vue du projet
      <select aria-label="Vue du projet" value={page} onChange={event => navigate(event.target.value)}>
        {projectGroups.map(([title, routes]) => <optgroup key={title} label={title}>
          {routes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </optgroup>)}
      </select>
    </label>
  </nav>;
}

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

export default function StockProWorkspace({userId, language, goBack, api, initialEquipmentId, onClearEquipmentLink,
  onOpenEngineeringSettings, stockReference}) {
  const key = "engineering.stock-pro.demo.v1:" + userId;
  const [data, setData] = useState(() => readSession(key));
  const [settings, setSettings] = useState(() => readStockSettings(userId, data.settings));
  const [screen, setScreen] = useState({id: initialEquipmentId ? "equipment" : "dashboard", query: ""});
  const [equipmentId, setEquipmentId] = useState(initialEquipmentId);
  const [simulationCatalogue, setSimulationCatalogue] = useState(false);
  const [message, setMessage] = useState("");
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const page = screen.id;
  const rootPage = groupForChild[page] || page;
  const isEngineeringPage = engineeringPages.has(page) && !(page === "items" && simulationCatalogue);
  const inventory = useStockEquipment(api, ["equipment", "requests", "scanner"].includes(page));
  const {branding, company, notifications} = settings;
  const brandName = branding.displayName || company.name;
  const workspaceData = {
    ...data,
    settings: {company: company.name, currency: company.currency, notifications: notifications.dashboard ? "Oui" : "Non"},
    equipment: inventory.equipment.map(row => ({id: row.id, name: row.designation, code: row.tag})),
    engineeringParts: stockReference.stock?.parts || []
  };

  const navigate = (id, query = "", selected = "", source = "") => {
    if (!Object.hasOwn(heading, id)) return;
    if (initialEquipmentId && (id !== "equipment" || selected !== initialEquipmentId)) onClearEquipmentLink();
    setEquipmentId(selected);
    setScreen({id, query});
    setSimulationCatalogue(source === "simulation");
    setMessage("");
  };
  function notify(kind, next) {
    if (!notifications.sound && !notifications.desktop) return;
    let body = kind === "requests" ? "Une demande de pièces d’essai a été mise à jour." : "";
    if (!body && next.movements !== data.movements) {
      const previousAlerts = new Set(warehouseSummary(data).alerts.map(row => row.id));
      const newAlerts = warehouseSummary(next).alerts.filter(row => !previousAlerts.has(row.id));
      if (newAlerts.length) body = "Le stock d’essai est descendu sous le seuil de réapprovisionnement.";
    }
    if (!body) return;
    if (notifications.sound) void playStockNotificationSound();
    if (notifications.desktop) void showStockBrowserNotification(brandName, body);
  }

  const persist = (kind, next, label) => {
    const {engineeringParts, ...records} = next;
    const demo = {...records, settings: data.settings, equipment: []};
    setData(demo);
    try {sessionStorage.setItem(key, JSON.stringify(demo));} catch {}
    setMessage(label);
    notify(kind, next);
  };
  const save = (kind, input, id) => persist(kind, applyDemoAction(workspaceData, {
    type: "save", kind, input, id, ...operation()
  }), "Enregistrement d’essai sauvegardé.");
  const transition = (kind, id, action) => persist(kind, applyDemoAction(data, {
    type: "transition", kind, id, action, ...operation()
  }), "Statut mis à jour.");
  const saveSettings = (group, value) => {
    const current = readStockSettings(userId, data.settings);
    const saved = saveStockSettings(userId, {...current, [group]: {...current[group], ...value}});
    setSettings(saved);
    return saved[group];
  };
  const importProjects = batches => {
    const result = mergeStockProjectReports(data, batches);
    if (result.imported) {
      try {sessionStorage.setItem(key, JSON.stringify(result.data));}
      catch {throw new Error("Le navigateur ne peut pas conserver ces projets dans l’onglet d’essai.");}
      setData(result.data);
    }
    return result;
  };

  function content() {
    if (page === "importProjects") return <StockProjectTransfer projects={data.projects} onImport={importProjects} locale={locale} />;
    if (page === "equipment") return <StockEquipment inventory={inventory} api={api} language={language} selectedId={equipmentId} settings={settings}
      onSelect={id => {if (!id) onClearEquipmentLink();setEquipmentId(id);}} />;
    if (page === "settings") return <StockProSettings settings={settings} onSave={saveSettings} />;
    if (page === "members") return <StockProPeople api={api} onOpenEngineeringSettings={onOpenEngineeringSettings} />;
    if (page === "organization") return <StockProOrganization {...stockReference} locale={locale} onOpenPeople={() => navigate("members")} />;
    if (page === "items" && !simulationCatalogue) return <StockProCatalog key={screen.query} {...stockReference} locale={locale}
      initialQuery={screen.query} onOpenSimulation={() => setSimulationCatalogue(true)} onOpenEquipment={tag => {
        const machine = stockReference.stock?.machines.find(row => row.tag === tag);
        if (machine?.id) navigate("equipment", "", machine.id);
      }} />;
    if (recordPages[page]) return <>
      {page === "items" && <div><button type="button" className="secondary stock-button" onClick={() => navigate("items")}>Catalogue Engineering</button></div>}
      {page === "requests" && inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
      <StockRecords key={page + "|" + screen.query} kind={page} data={workspaceData}
        locale={locale} initialQuery={screen.query} onSave={save} onTransition={transition} />
    </>;
    if (["dashboard", "control", "reports"].includes(page)) return <StockOverview key={page} kind={page} data={workspaceData} locale={locale} navigate={navigate} />;
    if (page === "map") return <StockMap data={data} navigate={navigate} />;
    if (page === "mobile") return <StockMobile data={data} navigate={navigate} />;
    if (page === "scanner") return <StockProScanner data={workspaceData} navigate={navigate} inventory={inventory} />;
    if (page === "timeline" || page === "projectReports") return <StockProjectTimeline key={page} data={data} locale={locale} kind={page} />;
    return null;
  }

  return <section className="stock-pro" aria-labelledby="stock-pro-title" style={{
    "--stock-pro-primary": branding.primary, "--stock-pro-secondary": branding.secondary, "--stock-pro-accent": branding.accent
  }}>
    <header className="pageTitle stock-pro-heading">
      <div className="stock-pro-brand">
        <img src={branding.logo || "/engineering-logo.svg"} alt="" />
        <div><h2 id="stock-pro-title">Gestion Stock Pro</h2><p className="stock-pro-brand-name" data-i18n-skip>{brandName}</p></div>
      </div>
      <div className="stock-pro-heading-actions">
        <button type="button" className="secondary stock-button stock-pro-desktop-scan" onClick={() => navigate("scanner")}><ScanLine size={17} /> Scanner</button>
        <button type="button" className="secondary stock-button" onClick={goBack}><ArrowLeft size={17} /> Données Engineering</button>
      </div>
    </header>
    <div className="stock-pro-demo">
      <strong>Mode essai</strong><span>Les pièces, équipements et comptes utilisent les données Engineering. Les opérations de magasin sont simulées dans cet onglet.</span>
    </div>
    <div className="stock-pro-layout">
      <StockProNavigation active={rootPage} onNavigate={navigate} />
      <div className="stock-pro-content">
        <header className="stock-pro-section-heading">
          <h3 className="stock-pro-subtitle">{heading[page]}</h3>
          <span className={isEngineeringPage ? "stock-pro-scope is-live" : "stock-pro-scope"}>
            {isEngineeringPage ? "Données Engineering" : page === "settings" ? "Réglages du navigateur" : "Simulation"}
          </span>
        </header>
        {rootPage === "projects" && <ProjectNavigation page={page} navigate={navigate} />}
        {related[page] && <div className="stock-pro-tabs">
          {related[page].map(([id, label]) => <button type="button" className="secondary" key={id}
            aria-current={id === page ? "page" : undefined} onClick={() => navigate(id)}>{label}</button>)}
        </div>}
        {message && <p className="stock-pro-message" role="status">{message}</p>}
        {content()}
      </div>
    </div>
  </section>;
}
