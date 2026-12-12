import React, { useEffect, useState } from "react";
import { permissionAllowed, permittedModule } from "../accessPolicy.js";
import { localisationName } from "../locationModel.js";
import "./qr.css";
import "./machineScan.css";

/* Fiche ouverte par le scan du QR code d'une machine. */
export default function MachineScan({ tag, user, api, onClose, onNavigate }) {
  const [machine, setMachine] = useState(null);
  const [parts, setParts] = useState({ historique: [], referentiel: [], lignes: [] });
  const [pms, setPms] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [tab, setTab] = useState("historique");

  const canParts = ["machines", "saisie", "pm", "liste"].some(m => permittedModule(user, m));
  const canAddRef = permissionAllowed(user, "machines", "edit");
  const canPanne = permittedModule(user, "saisie") && permissionAllowed(user, "saisie", "create");
  const canPm = permittedModule(user, "pm");

  const loadParts = () => canParts ? api("/api/machine-pieces/choix?machine=" + encodeURIComponent(tag)).then(setParts).catch(e => setError(e.message)) : null;
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await api("/api/modules/machines");
        const found = (Array.isArray(rows) ? rows : []).find(m => String(m.tag).toLowerCase() === tag.toLowerCase());
        if (!alive) return;
        if (!found) { setState("missing"); return; }
        setMachine(found); setState("ready");
        loadParts();
        if (canPm) api("/api/modules/pm").then(list => alive && setPms((list || []).filter(p => p.machine_tag === found.tag && p.statut === "Planifiée")
          .sort((a, b) => String(a.date_prevue).localeCompare(String(b.date_prevue))))).catch(() => {});
      } catch (e) { if (alive) { setError(e.message); setState("missing"); } }
    })();
    return () => { alive = false; };
  }, [tag]);

  const addRef = async event => {
    event.preventDefault();
    try {
      await api("/api/machine-pieces/referentiel", { method: "POST", body: JSON.stringify({ ...form, machine: machine.tag }) });
      setForm(null); setTab("referentiel"); loadParts();
    } catch (e) { setError(e.message); }
  };

  if (state === "loading") return <div className="ms-page"><div className="ms-card ms-center">Ouverture de la fiche {tag}…</div></div>;
  if (state === "missing") return <div className="ms-page"><div className="ms-card ms-center">
    <h2>Machine {tag} introuvable</h2><p>Elle n'existe pas ou n'est pas dans votre périmètre (localisation / département).</p>
    {error && <p className="ms-error">{error}</p>}<button type="button" className="primary" onClick={onClose}>Ouvrir l'application</button></div></div>;

  const today = new Date().toISOString().slice(0, 10);
  return <div className="ms-page">
    <section className="ms-hero">
      <div><span className="ms-eyebrow">FICHE MACHINE · QR CODE</span><h1>{machine.tag}</h1><p>{machine.designation || "Machine sans désignation"}</p>
        <div className="ms-meta"><span>{localisationName(machine.unite, { withSite: true })}</span>{machine.zone && <span>{machine.zone}</span>}{machine.departement && <span>{machine.departement}</span>}
          <span className={machine.actif === false || machine.actif === 0 ? "off" : "on"}>{machine.actif === false || machine.actif === 0 ? "Inactive" : "En service"}</span></div></div>
      <button type="button" className="ms-close" onClick={onClose}>Fermer ✕</button>
    </section>

    <section className="ms-actions">
      {canPanne && <button type="button" className="ms-action ms-red" onClick={() => onNavigate("saisie", { machine: machine.tag, unite: machine.unite })}><b>Déclarer une panne</b><small>Saisie avec la machine déjà remplie</small></button>}
      {canPm && <button type="button" className="ms-action ms-teal" onClick={() => onNavigate("pm", { query: machine.tag, status: "planned", label: "PM planifiées — " + machine.tag })}><b>Réaliser une PM</b><small>{pms.length} PM planifiée(s)</small></button>}
      {canAddRef && <button type="button" className="ms-action ms-violet" onClick={() => setForm({ nom: "", reference: "", description: "" })}><b>Ajouter une pièce</b><small>Au référentiel de la machine</small></button>}
    </section>
    {error && <div className="ms-error">{error}</div>}

    {canPm && pms.length > 0 && <section className="ms-card"><h3>PM planifiées</h3>
      <div className="ms-pmList">{pms.slice(0, 6).map(p => <div key={p.id} className={p.date_prevue < today ? "late" : ""}><b>{p.date_prevue}</b><span>{p.frequence || ""}{p.service_intervenant ? " · " + p.service_intervenant : ""}</span>{p.date_prevue < today && <em>En retard</em>}</div>)}</div></section>}

    {canParts && <section className="ms-card">
      <div className="ms-tabs"><button type="button" className={tab === "historique" ? "active" : ""} onClick={() => setTab("historique")}>Historique des pièces <b>{parts.lignes.length}</b></button>
        <button type="button" className={tab === "referentiel" ? "active" : ""} onClick={() => setTab("referentiel")}>Référentiel <b>{parts.referentiel.length}</b></button></div>
      {tab === "historique" ? (parts.lignes.length ? <div className="ms-rows">{parts.lignes.map(r => <div key={r.uid}>
          <span className={"ms-src ms-" + String(r.source).toLowerCase()}>{r.source}</span>
          <div><b>{r.nom}</b><small>{r.reference || "Sans référence"} · Qté {r.quantite}{r.wo ? " · " + r.wo : ""}</small></div><em>{r.date_utilisation}</em></div>)}</div>
        : <p className="ms-empty">Aucune pièce consommée pour cette machine.</p>)
      : (parts.referentiel.length ? <div className="ms-rows">{parts.referentiel.map(r => <div key={r.id}>
          <span className="ms-src ms-ref">Réf.</span><div><b>{r.nom}</b><small>{r.reference || "Sans référence"}{r.description ? " · " + r.description : ""}</small></div>
          <em>{r.utilisations ? r.utilisations + " utilisation(s)" : "Jamais utilisée"}</em></div>)}</div>
        : <p className="ms-empty">Aucune pièce dans le référentiel.</p>)}
    </section>}

    {form && <div className="modalBack"><form className="modal" onSubmit={addRef}>
      <div className="modalHead"><h3>Ajouter une pièce — {machine.tag}</h3><button type="button" className="iconButton" onClick={() => setForm(null)}>✕</button></div>
      <div className="formGrid">
        <label>Nom de la pièce<input required value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></label>
        <label>Référence<input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })} /></label>
        <label className="fullField">Description<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      </div>
      <div className="modalActions"><button type="button" onClick={() => setForm(null)}>Annuler</button><button className="primary" type="submit">Ajouter au référentiel</button></div>
    </form></div>}
  </div>;
}
