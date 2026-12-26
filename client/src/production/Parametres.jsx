import React, { useEffect, useMemo, useState } from "react";
import { Save, Search, ShieldCheck, Trash2, UserPlus, UserRound } from "lucide-react";
import { Paged } from "../table/Pager.jsx";
import { localisationName } from "../locationModel.js";
import { translateText } from "../i18nLookup.js";
import { EQUIPES } from "./trsModel.js";

const ROLES = [["responsable", "Responsable production"], ["lecture", "Lecture seule"]];
const poste = p => [p.fonction, p.service].filter(Boolean).join(" · ");
const simple = text => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* Paramètres du module (admin et admin2) : accès nominatif, responsable par unité, début des postes. */
export default function Parametres({ api, context, unites, onSaved }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [q, setQ] = useState("");
  const [d, setD] = useState({ responsables: context.responsables, equipes: context.equipes });
  const [change, setChange] = useState(false);
  const modifier = (cle, code, value) => { setChange(true); setD(c => ({ ...c, [cle]: { ...c[cle], [code]: value } })); };

  const load = () => api("/api/production/reglages").then(r => { setData(r); setError(""); }).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  const agir = async (id, action) => {
    setBusy(id); setError("");
    try { await action(); return true; } catch (e) { setError(e.message); return false; } finally { setBusy(""); }
  };
  const donner = (p, acces) => agir(p.id, async () => { await api("/api/production/acces/" + p.id, { method: "PUT", body: JSON.stringify({ role: p.role || "responsable", unites: p.unites || [], ...acces }) }); await load(); });
  const retirer = p => window.confirm(p.nom + " : " + translateText("retirer l’accès au module Production ?")) && agir(p.id, async () => { await api("/api/production/acces/" + p.id, { method: "DELETE" }); await load(); });
  const enregistrer = async event => {
    event.preventDefault();
    if (await agir("reglages", async () => { await api("/api/production/reglages", { method: "PUT", body: JSON.stringify(d) }); await onSaved(); })) setChange(false);
  };

  const trouves = useMemo(() => {
    const mots = simple(q).split(/\s+/).filter(Boolean);
    return data && q.trim().length >= 2 ? data.personnes.filter(p => mots.every(m => simple(p.nom + " " + poste(p)).includes(m))).slice(0, 8) : [];
  }, [q, data]);
  if (!data) return error ? <div className="formError" role="alert"><span>{error}</span> <button type="button" onClick={load}>Réessayer</button></div> : <div className="trs-skel" aria-busy="true" />;

  return <div className="trs-set">
    {error && <div className="formError" role="alert">{error}</div>}
    <section className="trs-card">
      <h2>Qui accède au module Production</h2>
      <p>Seules ces personnes voient le module. Un responsable production saisit et modifie ; en lecture seule, il consulte.</p>
      <label className="trs-search"><Search aria-hidden="true" /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Ajouter une personne : nom, poste ou service" aria-label="Ajouter une personne : nom, poste ou service" /></label>
      {q.trim().length >= 2 && <ul className="trs-people">{trouves.length ? trouves.map(p => <li key={p.id}>
        <UserRound aria-hidden="true" /><span data-i18n-skip=""><b>{p.nom}</b><small>{poste(p)}</small></span>
        <button type="button" className="primary" disabled={busy === p.id} onClick={() => donner(p, {}).then(ok => ok && setQ(""))}><UserPlus /> Donner l’accès</button></li>) : <li className="vide">Aucune personne active trouvée.</li>}</ul>}
      <ul className="trs-people fixe">{data.admins.map(p => <li key={p.id}><ShieldCheck aria-hidden="true" /><span><b data-i18n-skip="">{p.nom}</b><small>Administrateur du module : accès complet, toujours actif</small></span></li>)}</ul>
      {data.membres.length ? <Paged rows={data.membres} unit="personne(s)">{page => <ul className="trs-people">{page.map(p => <li key={p.id} className="membre">
        <UserRound aria-hidden="true" /><span data-i18n-skip=""><b>{p.nom}</b><small>{poste(p)}</small></span>
        <select aria-label="Rôle" value={p.role} disabled={busy === p.id} onChange={e => donner(p, { role: e.target.value })}>{ROLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        <button type="button" className="trs-del" title="Retirer l’accès" aria-label="Retirer l’accès" disabled={busy === p.id} onClick={() => retirer(p)}><Trash2 /></button>
        <div className="trs-chips" role="group" aria-label="Unités"><button type="button" aria-pressed={!p.unites.length} disabled={busy === p.id} onClick={() => p.unites.length && donner(p, { unites: [] })}>Toutes les unités</button>
          {unites.map(u => { const on = p.unites.includes(u); return <button type="button" key={u} aria-pressed={on} disabled={busy === p.id} onClick={() => donner(p, { unites: on ? p.unites.filter(x => x !== u) : [...p.unites, u] })}>{localisationName(u, { withSite: true })}</button>; })}</div>
      </li>)}</ul>}</Paged> : <p>Personne d’autre n’a accès pour le moment.</p>}
    </section>

    <form className="trs-card" onSubmit={enregistrer}>
      <h2>Responsable production par unité</h2>
      <p>Ce nom se remplit tout seul dans chaque nouvelle saisie de l’unité.</p>
      <datalist id="trs-personnes">{[...data.membres, ...data.personnes].map(p => <option key={p.id} value={p.nom} />)}</datalist>
      <div className="trs-champs">{unites.map(u => <label key={u}>{localisationName(u, { withSite: true })}<input list="trs-personnes" maxLength={120} data-i18n-skip="" value={d.responsables[u] || ""} onChange={e => modifier("responsables", u, e.target.value)} /></label>)}</div>
      <h2>Début des postes</h2>
      <p>Ces heures servent à savoir quelles pannes et PM tombent pendant un poste. Les saisies déjà enregistrées gardent les leurs.</p>
      <div className="trs-champs">{EQUIPES.map(([id, label]) => <label key={id}>{label}<input type="time" required value={d.equipes[id]} onChange={e => modifier("equipes", id, e.target.value)} /></label>)}</div>
      <button type="submit" className="primary" disabled={!change || busy === "reglages"}><Save /> {busy === "reglages" ? "Enregistrement..." : "Enregistrer"}</button>
    </form>
  </div>;
}
