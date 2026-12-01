import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { applyDemoAction, createStockProDemo, today, warehouseSummary } from "./stockProModel.js";
import { navigation, pageTitles, recordPages } from "./stockProPages.js";
import { StockRecords } from "./StockProRecords.jsx";
import { StockLinks, StockMap, StockMobile, StockOverview, StockProjectTimeline, StockScanner } from "./StockProViews.jsx";
import StockEquipment, { useStockEquipment } from "./StockEquipment.jsx";
import StockProSettings from "./StockProSettings.jsx";
import { readStockSettings, saveStockSettings } from "./stockProSettings.js";
import { playStockNotificationSound, showStockBrowserNotification } from "./stockProNotifications.js";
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
  const [settings, setSettings] = useState(() => readStockSettings(userId, data.settings));
  const [screen, setScreen] = useState({id: initialEquipmentId ? "equipment" : "dashboard", query: ""});
  const [equipmentId, setEquipmentId] = useState(initialEquipmentId);
  const [message, setMessage] = useState("");
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const page = screen.id;
  const rootPage = groupForChild[page] || page;
  const inventory = useStockEquipment(api, ["equipment", "requests", "scanner"].includes(page));
  const {branding, company, notifications} = settings;
  const brandName = branding.displayName || company.name;
  const workspaceData = {
    ...data,
    settings: {company: company.name, currency: company.currency, notifications: notifications.dashboard ? "Oui" : "Non"},
    equipment: inventory.equipment.map(row => ({id: row.id, name: row.designation, code: row.tag}))
  };

  const navigate = (id, query = "", selected = "") => {
    if (!Object.hasOwn(heading, id)) return;
    if (initialEquipmentId && (id !== "equipment" || selected !== initialEquipmentId)) onClearEquipmentLink();
    setEquipmentId(selected);
    setScreen({id, query});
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
    const demo = {...next, settings: data.settings, equipment: []};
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

  function content() {
    if (page === "equipment") return <StockEquipment inventory={inventory} api={api} language={language} selectedId={equipmentId} settings={settings}
      onSelect={id => {if (!id) onClearEquipmentLink();setEquipmentId(id);}} />;
    if (page === "settings") return <StockProSettings settings={settings} onSave={saveSettings} />;
    if (recordPages[page]) return <>
      {page === "requests" && inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
      <StockRecords key={page + "|" + screen.query} kind={page} data={workspaceData}
        locale={locale} initialQuery={screen.query} onSave={save} onTransition={transition} />
    </>;
    if (["dashboard", "control", "reports"].includes(page)) return <StockOverview key={page} kind={page} data={workspaceData} locale={locale} navigate={navigate} />;
    if (page === "map") return <StockMap data={data} navigate={navigate} />;
    if (page === "mobile") return <StockMobile data={data} navigate={navigate} />;
    if (page === "scanner") return <StockScanner data={workspaceData} navigate={navigate} inventory={inventory} />;
    if (page === "timeline" || page === "projectReports") return <StockProjectTimeline key={page} data={data} locale={locale} kind={page} />;
    if (page === "organization") return <StockLinks navigate={navigate} pages={related.organization} />;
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
