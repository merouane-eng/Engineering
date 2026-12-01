import React, { useState } from "react";
import { Activity, Boxes, ClipboardCheck, ClipboardList, FolderKanban, Gauge, LayoutDashboard, Map, MapPin,
  ScanLine, Search, Settings, Smartphone, Tags, Users, Warehouse, Workflow, Wrench, ArrowLeftRight, BarChart3 } from "lucide-react";
import { normAccess } from "./accessPolicy.js";
import { navigation } from "./stockProPages.js";

const icons = {
  dashboard: LayoutDashboard, projects: FolderKanban, items: Boxes, mobile: Smartphone, categories: Tags,
  requests: ClipboardList, equipment: Wrench, movements: Activity, warehouses: Warehouse, locations: MapPin,
  map: Map, control: Gauge, transfers: ArrowLeftRight, counts: ClipboardCheck, reports: BarChart3,
  members: Users, organization: Workflow, settings: Settings
};

export default function StockProNavigation({active, onNavigate}) {
  const [query, setQuery] = useState("");
  const search = normAccess(query);
  const matches = navigation.map(([label, routes]) => [label, routes.filter(([, name]) => normAccess(name).includes(search))]);
  return <>
    <nav className="stock-pro-nav" aria-label="Sous-modules Gestion Stock Pro">
      <div className="stock-pro-nav-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" aria-label="Rechercher un module" placeholder="Rechercher un module"
          value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            const pages = matches.flatMap(([, routes]) => routes);
            if (event.key === "Enter" && pages.length === 1) {
              onNavigate(pages[0][0]);
              setQuery("");
            }
          }} />
      </div>
      {matches.map(([label, routes]) => routes.length > 0 && <div key={label} className="stock-pro-group">
        <h3>{label}</h3>
        {routes.map(([id, name]) => {
          const Icon = icons[id];
          return <button type="button" key={id} aria-current={active === id ? "page" : undefined}
            onClick={() => {onNavigate(id);setQuery("");}}><Icon size={16} aria-hidden="true" /><span>{name}</span></button>;
        })}
      </div>)}
      {matches.every(([, routes]) => !routes.length) && <p className="stock-pro-nav-empty">Aucun module trouvé.</p>}
    </nav>
    <div className="stock-pro-mobile-nav">
      <label className="stock-pro-field stock-pro-picker">
        <span>Sous-module</span>
        <select aria-label="Sous-module" value={active} onChange={event => onNavigate(event.target.value)}>
          {navigation.map(([label, routes]) => <optgroup label={label} key={label}>
            {routes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </optgroup>)}
        </select>
      </label>
      <div className="stock-pro-mobile-shortcuts">
        <button type="button" className="secondary stock-button" onClick={() => onNavigate("scanner")}><ScanLine size={16} /> Scanner</button>
        <button type="button" className="secondary stock-button" onClick={() => onNavigate("equipment")}><Wrench size={16} /> Équipements</button>
      </div>
    </div>
  </>;
}
