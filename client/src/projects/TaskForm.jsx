// Formulaire tâche / sous-tâche (fiche projet, Kanban, Gantt et calendrier).
import React, { useState } from "react";
import { ListChecks, AlertTriangle } from "lucide-react";
import { TASK_STATUSES, PRIORITIES } from "./projectModel.js";
import { Modal, Field, PersonSelect, Select, useForm, J } from "./ui.jsx";

export default function TaskForm({ api, ctx, projectId, projects, task, parents = [], defaults = {}, onClose, onSaved }) {
  const isEdit = !!task?.id;
  const { values: v, set, bind } = useForm({ statut: "a_faire", priorite: "moyenne", poids: 1, avancement: 0, ...defaults, ...(task || {}) });
  const [pid, setPid] = useState(projectId || task?.projet_id || "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submit = async e => {
    e.preventDefault(); setError("");
    if (!String(v.titre || "").trim()) return setError("Le titre est obligatoire.");
    if (!pid) return setError("Choisissez le projet.");
    if (v.debut && v.echeance && v.echeance < v.debut) return setError("L'échéance est avant la date de début.");
    const fields = ["titre", "description", "responsable_id", "service", "debut", "echeance", "priorite", "statut", "avancement", "poids", "duree_estimee_h", "duree_reelle_h", "parent_id", "reunion_id"];
    const body = Object.fromEntries(fields.filter(k => isEdit ? String(v[k] ?? "") !== String(task[k] ?? "") : v[k] != null && v[k] !== "").map(k => [k, v[k] === "" ? null : v[k]]));
    if (isEdit && !Object.keys(body).length) return onClose();
    setBusy(true);
    try {
      const row = isEdit ? await api("/api/projets/taches/" + task.id, { method: "PATCH", body: J(body) }) : await api("/api/projets/" + pid + "/taches", { method: "POST", body: J(body) });
      onSaved(row);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const person = ctx.people.find(p => p.id === v.responsable_id);
  return <Modal title={isEdit ? "Tâche " + task.reference : v.parent_id ? "Nouvelle sous-tâche" : "Nouvelle tâche"} subtitle={isEdit ? task.titre : null} icon={ListChecks} size="lg" onClose={onClose}
    footer={<><button type="button" className="prj-btn" onClick={onClose}>Annuler</button><button type="submit" form="prj-task-form" className="prj-btn go" disabled={busy}>{busy ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer"}</button></>}>
    <form id="prj-task-form" className="prj-form" onSubmit={submit}>
      {error && <div className="prj-alert wide"><AlertTriangle />{error}</div>}
      <fieldset><legend>Tâche</legend>
        {!projectId && !isEdit && <Field label="Projet" required wide><Select list={(projects || []).map(p => [String(p.id), p.reference + " · " + p.titre])} value={String(pid || "")} onChange={x => setPid(x)} empty="— Choisir un projet —" /></Field>}
        <Field label="Titre" required wide><input {...bind("titre")} maxLength={200} /></Field>
        {parents.length > 0 && <Field label="Tâche mère" hint="Vide = tâche principale"><Select list={parents.filter(p => p.id !== task?.id).map(p => [String(p.id), p.reference + " · " + p.titre])} value={v.parent_id ? String(v.parent_id) : ""} onChange={x => set("parent_id", x ? Number(x) : null)} empty="— Aucune —" /></Field>}
        <Field label="Responsable"><PersonSelect people={ctx.people} value={v.responsable_id} onChange={x => { set("responsable_id", x); const p = ctx.people.find(y => y.id === x); if (p?.service && !v.service) set("service", p.service); }} /></Field>
        <Field label="Département responsable"><input {...bind("service")} maxLength={200} placeholder={person?.service || ""} /></Field>
        <Field label="Description" wide><textarea {...bind("description")} rows={3} /></Field>
      </fieldset>
      <fieldset><legend>Planning et suivi</legend>
        <Field label="Début"><input type="date" {...bind("debut")} /></Field>
        <Field label="Échéance"><input type="date" {...bind("echeance")} min={v.debut || undefined} /></Field>
        <Field label="Priorité"><Select list={PRIORITIES} value={v.priorite} onChange={x => set("priorite", x)} /></Field>
        <Field label="Statut"><Select list={TASK_STATUSES} value={v.statut} onChange={x => set("statut", x)} /></Field>
        <Field label={"Avancement : " + Math.round(Number(v.avancement) || 0) + " %"}><input type="range" min="0" max="100" step="5" {...bind("avancement")} /></Field>
        <Field label="Poids" hint="Part de la tâche dans l'avancement du projet (1 par défaut)."><input type="number" min="0" step="0.5" {...bind("poids")} /></Field>
        <Field label="Durée estimée (h)"><input type="number" min="0" step="0.5" {...bind("duree_estimee_h")} /></Field>
        <Field label="Durée réelle (h)"><input type="number" min="0" step="0.5" {...bind("duree_reelle_h")} /></Field>
      </fieldset>
    </form>
  </Modal>;
}
