// Accès au module Gestion de projets : liste nominative tenue par les administrateurs.
// Les droits sont enregistrés dans le système de droits existant (règles « personne »).
import { Paged } from "../table/Pager.jsx";
import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck, UserPlus, Search, Trash2, ShieldAlert } from "lucide-react";
import { Avatar, Empty, J, useConfirm } from "./ui.jsx";
import "./projects.css";

const fullName = p => [p.nom, p.prenom].filter(Boolean).join(" ");

// base : route serveur ; withRights : cases Créer / Modifier (Gestion de projets) ; sinon simple liste d'accès (Stock).
export default function AccessPanel({ api, base = "/api/projets/acces", moduleName = "Gestion de projets", withRights = true,
  intro = "Seuls les administrateurs et les personnes de cette liste voient la Gestion de projets. Seuls les administrateurs modifient cette liste." }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [q, setQ] = useState("");
  const [confirmNode, ask] = useConfirm();
  const load = () => api(base).then(d => { setData(d); setError(""); }).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (p, rights) => {
    setBusy(p.id);
    try { await api(base + "/" + p.id, { method: "PUT", body: J(rights) }); await load(); setQ(""); }
    catch (e) { setError(e.message); } finally { setBusy(""); }
  };
  const remove = async p => {
    if (!await ask(fullName(p) + " n'aura plus accès au module " + moduleName + ".", { title: "Retirer l'accès", confirm: "Retirer" })) return;
    setBusy(p.id);
    try { await api(base + "/" + p.id, { method: "DELETE" }); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(""); }
  };

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!data || s.length < 2) return [];
    return data.personnes.filter(p => [p.nom, p.prenom, p.fonction, p.service].join(" ").toLowerCase().includes(s)).slice(0, 8);
  }, [q, data]);

  if (error && !data) return <div className="prj"><div className="prj-alert"><ShieldAlert />{error}</div></div>;
  if (!data) return <div className="prj-skel tall" />;
  return <div className="prj prj-access">
    {confirmNode}
    <div className="prj-sectionHead"><div><h2>Accès au module</h2>
      <p>{intro}</p></div></div>
    {error && <div className="prj-alert"><ShieldAlert />{error}</div>}

    <section className="prj-card">
      <h3 className="prj-accessTitle"><UserPlus /> Ajouter une personne</h3>
      <label className="prj-search"><Search /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, prénom, poste ou service (2 lettres minimum)" aria-label="Rechercher une personne" /></label>
      {q.trim().length >= 2 && <ul className="prj-accessResults">
        {matches.length ? matches.map(p => <li key={p.id}>
          <Avatar name={fullName(p)} /><span><strong>{fullName(p)}</strong><small>{[p.fonction, p.service].filter(Boolean).join(" · ")}</small></span>
          <button type="button" className="prj-btn go" disabled={busy === p.id} onClick={() => save(p, { view: true, create: true, edit: true })}><UserPlus /> Donner l'accès</button>
        </li>) : <li className="muted">Aucune personne active trouvée.</li>}
      </ul>}
    </section>

    <section className="prj-card flush">
      <h3 className="prj-accessTitle pad"><ShieldCheck /> Personnes autorisées <em>{data.membres.length}</em></h3>
      {data.membres.length ? <Paged rows={data.membres} unit="personne(s)">{pageRows=><div className="prj-tableWrap"><table className="prj-table"><thead><tr>
        <th>Personne</th><th>Poste</th><th>Service</th>{withRights && <><th className="ctr">Voir</th><th className="ctr">Créer</th><th className="ctr">Modifier</th></>}<th className="act" /></tr></thead>
        <tbody>{pageRows.map(p => <tr key={p.id}>
          <td><span className="prj-accessName"><Avatar name={fullName(p)} /><strong>{fullName(p)}</strong></span></td>
          <td>{p.fonction || "—"}</td><td>{p.service || "—"}</td>
          {withRights && <>
          <td className="ctr"><input type="checkbox" checked readOnly disabled aria-label="Voir" /></td>
          <td className="ctr"><input type="checkbox" checked={p.create} disabled={busy === p.id} aria-label={"Créer pour " + fullName(p)} onChange={e => save(p, { view: true, create: e.target.checked, edit: p.edit })} /></td>
          <td className="ctr"><input type="checkbox" checked={p.edit} disabled={busy === p.id} aria-label={"Modifier pour " + fullName(p)} onChange={e => save(p, { view: true, create: p.create, edit: e.target.checked })} /></td>
          </>}
          <td className="act"><button type="button" className="prj-icon danger" disabled={busy === p.id} aria-label={"Retirer l'accès de " + fullName(p)} title="Retirer l'accès" onClick={() => remove(p)}><Trash2 /></button></td>
        </tr>)}</tbody></table></div>}</Paged>
        : <Empty icon={ShieldCheck} title="Aucune personne autorisée">Seuls les administrateurs voient le module.</Empty>}
    </section>

    <section className="prj-card">
      <h3 className="prj-accessTitle"><ShieldCheck /> Administrateurs <em>{data.admins.length}</em></h3>
      <p className="prj-accessNote">Accès complet automatique, non modifiable ici.</p>
      <div className="prj-accessChips">{data.admins.map(p => <span key={p.id}><Avatar name={fullName(p)} size={22} />{fullName(p)}</span>)}</div>
    </section>
  </div>;
}
