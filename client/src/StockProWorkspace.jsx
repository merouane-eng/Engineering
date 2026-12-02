import React, { useEffect, useRef, useState } from "react";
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
import StockProjectTransfer from "./StockProjectTransfer.jsx";
import { mergeStockProjectReports } from "./stockProjectImport.js";
import StockProSettings from "./StockProSettings.jsx";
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
const sharedStock = import.meta.env.VITE_STOCK_TEST_SHARED === "1";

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

export default function StockProWorkspace({originalShell = false, userId, canManage, language, goBack, api, initialEquipmentId, onClearEquipmentLink,
  onOpenEngineeringSettings, stockReference}) {
  const key = "engineering.stock-pro.demo.v1:" + userId;
  const [localData, setData] = useState(() => readSession(key));
  const [snapshot, setSnapshot] = useState(null);
  const [serverError, setServerError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const writing = useRef(false);
  const data = snapshot?.data || localData;
  const [browserSettings, setBrowserSettings] = useState(() => readStockSettings(userId, localData.settings));
  const settings = {...browserSettings, ...snapshot?.data?.stockProfile};
  useEffect(() => {
    if (!sharedStock) return;
    const controller = new AbortController();
    setServerError("");
    api("/api/stock-test/workspace", {signal: controller.signal}).then(value => {
      if (!controller.signal.aborted) setSnapshot(previous => !previous || value.revision >= previous.revision ? value : previous);
    }).catch(error => {
      if (!controller.signal.aborted) setServerError(error.message);
    });
    return () => controller.abort();
  }, [api, reloadCount]);
  const [screen, setScreen] = useState({id: canManage ? (initialEquipmentId ? "equipment" : "dashboard") : "requests", query: ""});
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
    if (!canManage || !Object.hasOwn(heading, id)) return;
    if (initialEquipmentId && (id !== "equipment" || selected !== initialEquipmentId)) onClearEquipmentLink();
    setEquipmentId(selected);
    setScreen({id, query});
    setSimulationCatalogue(source === "simulation" || (originalShell && id === "items" && source !== "engineering"));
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
  async function write(action, label) {
    if (!snapshot) throw new Error("Le magasin TEST est en cours de chargement.");
    if (writing.current) throw new Error("Une autre opération est déjà en cours.");
    writing.current = true;
    try {
      const next = await api("/api/stock-test/workspace/action", {
        method: "POST", body: JSON.stringify({...action, operationId: crypto.randomUUID(), revision: snapshot.revision})
      });
      setSnapshot(next);
      setMessage(label);
      notify(action.kind, next.data);
      return next;
    } catch (error) {
      setReloadCount(value => value + 1);
      throw error;
    } finally {
      writing.current = false;
    }
  }
  const save = (kind, input, id) => sharedStock
    ? write({type: "save", kind, input, id}, "Enregistrement sauvegardé dans le magasin TEST.")
    : persist(kind, applyDemoAction(workspaceData, {type: "save", kind, input, id, ...operation()}), "Enregistrement d’essai sauvegardé.");
  const transition = (kind, id, action) => sharedStock
    ? write({type: "transition", kind, id, action}, "Statut mis à jour dans le magasin TEST.")
    : persist(kind, applyDemoAction(data, {type: "transition", kind, id, action, ...operation()}), "Statut mis à jour.");
  async function saveSettings(group, value) {
    const current = {...settings, [group]: {...settings[group], ...value}};
    if (sharedStock && group !== "notifications") {
      return (await write({type: "profile", input: current}, "Paramètres du magasin TEST mis à jour.")).data.stockProfile[group];
    }
    const saved = saveStockSettings(userId, {...browserSettings, [group]: current[group]});
    setBrowserSettings(saved);
    return saved[group];
  }
  const importProjects = async batches => {
    if (sharedStock) return (await write({type: "importProjects", input: batches}, "Portefeuille TEST mis à jour.")).importResult;
    const result = mergeStockProjectReports(data, batches);
    if (result.imported) {
      try {sessionStorage.setItem(key, JSON.stringify(result.data));}
      catch {throw new Error("Le navigateur ne peut pas conserver ces projets dans l’onglet d’essai.");}
      setData(result.data);
    }
    return result;
  };

  function content() {
    if (page === "settings") return <StockProSettings settings={settings} onSave={saveSettings} shared={sharedStock} />;
    if (page === "importProjects") return <StockProjectTransfer projects={data.projects} onImport={importProjects} locale={locale} />;
    if (page === "equipment") return <StockEquipment inventory={inventory} api={api} language={language} selectedId={equipmentId} settings={settings}
      onSelect={id => {if (!id) onClearEquipmentLink();setEquipmentId(id);}} />;
    if (page === "members") return <StockProPeople api={api} onOpenEngineeringSettings={onOpenEngineeringSettings} />;
    if (page === "organization") return <StockProOrganization {...stockReference} locale={locale} onOpenPeople={() => navigate("members")} />;
    if (page === "items" && !simulationCatalogue) return <StockProCatalog key={screen.query} {...stockReference} locale={locale}
      initialQuery={screen.query} onOpenSimulation={() => setSimulationCatalogue(true)} onOpenEquipment={tag => {
        const machine = stockReference.stock?.machines.find(row => row.tag === tag);
        if (machine?.id) navigate("equipment", "", machine.id);
      }} />;
    if (recordPages[page]) return <>
      {page === "items" && <div><button type="button" className="secondary stock-button" onClick={() => navigate("items", "", "", "engineering")}>Catalogue Engineering</button></div>}
      {page === "requests" && inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
      <StockRecords key={page + "|" + screen.query} kind={page} data={workspaceData}
        locale={locale} initialQuery={screen.query} onSave={save} onTransition={canManage ? transition : undefined} printSettings={settings} />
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
        <a className="secondary stock-button" href={originalShell ? "/stock-pro/?view=equipment" : "/stock-pro/"}>
          {originalShell ? "Dossiers équipements Stock Pro" : "Ouvrir l’interface Stock Pro"}
        </a>
        {sharedStock && <button type="button" className="secondary stock-button" onClick={() => setReloadCount(value => value + 1)}>Actualiser le magasin</button>}
        {canManage && <button type="button" className="secondary stock-button stock-pro-desktop-scan" onClick={() => navigate("scanner")}><ScanLine size={17} /> Scanner</button>}
        <button type="button" className="secondary stock-button" onClick={goBack}><ArrowLeft size={17} /> Données Engineering</button>
      </div>
    </header>
    <div className="stock-pro-demo">
      <strong>Mode essai</strong><span>{sharedStock
        ? "Les opérations sont partagées entre les comptes autorisés dans la copie isolée du magasin TEST."
        : "Les pièces, équipements et comptes utilisent les données Engineering. Les opérations de magasin sont simulées dans cet onglet."}</span>
    </div>
    <div className={canManage ? "stock-pro-layout" : undefined}>
      {canManage && <StockProNavigation active={rootPage} onNavigate={navigate} originalShell={originalShell} />}
      <div className="stock-pro-content">
        <header className="stock-pro-section-heading">
          <h3 className="stock-pro-subtitle">{heading[page]}</h3>
          <span className={isEngineeringPage ? "stock-pro-scope is-live" : "stock-pro-scope"}>
            {isEngineeringPage ? "Données Engineering" : sharedStock ? "Magasin TEST" : "Simulation"}
          </span>
        </header>
        {rootPage === "projects" && <ProjectNavigation page={page} navigate={navigate} />}
        {related[page] && <div className="stock-pro-tabs">
          {related[page].map(([id, label]) => <button type="button" className="secondary" key={id}
            aria-current={id === page ? "page" : undefined} onClick={() => navigate(id)}>{label}</button>)}
        </div>}
        {message && <p className="stock-pro-message" role="status">{message}</p>}
        {serverError && <p className="formError" role="alert">{serverError}</p>}
        {sharedStock && !snapshot && !serverError && <p role="status">Chargement du magasin TEST…</p>}
        {(!sharedStock || snapshot) && content()}
      </div>
    </div>
  </section>;
}
