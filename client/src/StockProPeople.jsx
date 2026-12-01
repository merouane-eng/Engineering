import React, { useEffect, useState } from "react";
import { Settings2, ShieldCheck, UsersRound } from "lucide-react";
import AccessPermissions from "./AccessPermissions.jsx";
import EffectifRH from "./EffectifRH.jsx";
import { isAdmin, normAccess } from "./accessPolicy.js";
import { localisationSite, SITES } from "./locationModel.js";
import { StockGrid } from "./StockProRecords.jsx";
import "./stockProPeople.css";

const roles = {
  admin: "Administrateur",
  superviseur: "Superviseur",
  technicien: "Technicien"
};

const columns = [
  ["name", "Collaborateur"], ["username", "Identifiant"], ["role", "Rôle"],
  ["service", "Service"], ["sites", "Sites"], ["status", "Statut"]
];

const views = [
  ["accounts", "Comptes", UsersRound],
  ["assignments", "Effectif et affectations", Settings2],
  ["permissions", "Autorisations", ShieldCheck]
];

const asBoolean = value => [true, 1, "1", "true"].includes(value);

function accountSummary(employee) {
  const sites = SITES.filter(site => String(employee.site || "").includes(site));
  const units = Array.isArray(employee.units) ? employee.units : [];
  const role = employee.role || (asBoolean(employee.is_admin) ? "admin" :
    /superviseur|supervisor/i.test(employee.fonction || "") ? "superviseur" : "technicien");
  return {
    id: employee.id,
    name: [employee.prenom, employee.nom].filter(Boolean).join(" "),
    username: employee.username,
    role,
    service: employee.service,
    sites: asBoolean(employee.toutes_unites) ? SITES : units.length ? [...new Set(units.map(localisationSite))] : sites,
    active: asBoolean(employee.actif)
  };
}

function AccountDirectory({api, onOpenEngineeringSettings}) {
  const [data, setData] = useState({rows: [], loading: true, error: ""});
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [site, setSite] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    setData(previous => ({...previous, error: "", loading: true}));
    api("/api/modules/effectif").then(employees => {
      if (!Array.isArray(employees)) throw new Error("Le répertoire des comptes est indisponible.");
      if (current) setData({rows: employees.map(accountSummary), loading: false, error: ""});
    }).catch(error => {
      if (current) setData({rows: [], loading: false, error: error.message});
    });
    return () => {current = false;};
  }, [api, reload]);

  const search = normAccess(query);
  const visible = data.rows.filter(row =>
    (!role || row.role === role) && (!site || row.sites.includes(site)) &&
    (!status || row.active === (status === "active")) &&
    (!search || normAccess([row.name, row.username, row.service].join(" ")).includes(search)));

  function cell(row, column) {
    if (column === "role") return roles[row.role] || row.role;
    if (column === "sites") return row.sites.join(" · ") || "À affecter";
    if (column === "status") return <span className={row.active ? "people-status is-active" : "people-status"}>
      {row.active ? "Actif" : "Inactif"}
    </span>;
    return row[column] || "—";
  }

  return <section className="stock-pro-card" aria-label="Répertoire des comptes Engineering">
    <div className="stock-pro-card-head">
      <h3>Comptes Engineering</h3>
      <div className="stock-people-actions">
        {onOpenEngineeringSettings && <button className="secondary stock-button" type="button" onClick={onOpenEngineeringSettings}>
          <Settings2 size={16} aria-hidden="true" /> Paramètres d’accès Engineering
        </button>}
        <button className="secondary stock-button" type="button" disabled={data.loading} onClick={() => setReload(value => value + 1)}>
          Actualiser
        </button>
      </div>
    </div>
    <div className="stock-people-filters">
      <label>Recherche<input type="search" placeholder="Nom, identifiant ou service" value={query}
        onChange={event => {setQuery(event.target.value);setPage(0);}} /></label>
      <label>Rôle<select value={role} onChange={event => {setRole(event.target.value);setPage(0);}}>
        <option value="">Tous les rôles</option>
        {Object.entries(roles).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <label>Site<select value={site} onChange={event => {setSite(event.target.value);setPage(0);}}>
        <option value="">Tous les sites</option>
        {SITES.map(label => <option key={label}>{label}</option>)}
      </select></label>
      <label>Statut<select value={status} onChange={event => {setStatus(event.target.value);setPage(0);}}>
        <option value="">Tous les statuts</option>
        <option value="active">Actif</option><option value="inactive">Inactif</option>
      </select></label>
    </div>
    {data.loading && <p role="status">Chargement des comptes…</p>}
    {data.error && <p className="formError" role="alert">{data.error}</p>}
    {!data.loading && !data.error && <>
      <p role="status">{visible.length} / {data.rows.length} comptes</p>
      <StockGrid columns={columns} rows={visible} rowKey={row => row.id} renderCell={cell} page={page} setPage={setPage} />
    </>}
  </section>;
}

export default function StockProPeople({api, onOpenEngineeringSettings}) {
  const [session, setSession] = useState({loading: true, user: null, error: ""});
  const [view, setView] = useState("accounts");

  useEffect(() => {
    let current = true;
    setSession({loading: true, user: null, error: ""});
    api("/api/me").then(user => {
      if (current) setSession({loading: false, user, error: ""});
    }).catch(error => {
      if (current) setSession({loading: false, user: null, error: error.message});
    });
    return () => {current = false;};
  }, [api]);

  if (session.loading) return <p role="status">Vérification de la session Engineering…</p>;
  if (!isAdmin(session.user)) return <p className="formError" role="alert">
    {session.error || "La gestion des utilisateurs est réservée aux administrateurs Engineering."}
  </p>;

  return <div className="stock-pro-people">
    <p className="stock-people-note">Les comptes, les affectations et les droits sont ceux d’Engineering. Les modifications enregistrées s’appliquent à ces comptes.</p>
    <nav aria-label="Administration des utilisateurs" className="stock-people-views">
      {views.map(([id, title, Icon]) => <button className="secondary stock-button" type="button" key={id}
        aria-pressed={view === id} onClick={() => setView(id)}><Icon size={16} aria-hidden="true" /> {title}</button>)}
    </nav>
    {view === "accounts" && <AccountDirectory api={api} onOpenEngineeringSettings={onOpenEngineeringSettings} />}
    {view === "assignments" && <EffectifRH user={session.user} api={api} />}
    {view === "permissions" && <AccessPermissions api={api} />}
  </div>;
}
