import React, { useEffect, useMemo, useState } from "react";
import { CalendarCheck, Plus, Save, Trash2, Wrench, X } from "lucide-react";
import MachineCombo from "../failure/MachineCombo.jsx";
import { EQUIPES, MAX_ARRETS, MOTIFS, UNITES_COMPTEES, calculer, lireSaisie } from "./trsModel.js";
import { arretsAuto } from "./syncModel.js";
import { localisationName } from "../locationModel.js";
import { cadenceAffichee, duree, pct } from "./format.js";

const arrondi = value => String(Math.round(value * 10000) / 10000);
let suivant = 0;
const ligne = data => ({ key: ++suivant, motif: "", minutes: "", ...data });

// Responsable de l'unité (Paramètres) ; à défaut, le responsable production connecté.
const responsableDe = (context, unite) => (unite && context.responsables[unite]) || (context.moi.role === "responsable" ? context.moi.nom : "");

function depart(row, context, initial) {
  const jour = context.aujourdhui, machine = context.machines.find(m => m.tag === initial?.machine_tag);
  if (!row) return { date_jour: jour, equipe: "matin", heure_debut: context.equipes.matin, exclus: [], responsable: responsableDe(context, machine?.unite), machine_tag: "", produit: "", lot: "", unite_comptee: "unités", cadence: "", cadence_base: "h", heures: "8", minutes: "0", arrets: [], qte_totale: "", qte_rebut: "", commentaire: "", ...initial };
  return { ...row, heure_debut: row.heure_debut || context.equipes[row.equipe], exclus: row.exclus || [], responsable: row.responsable || "", cadence: arrondi(cadenceAffichee(row)), heures: String(Math.floor(row.minutes_ouverture / 60)), minutes: String(row.minutes_ouverture % 60),
    qte_totale: String(row.qte_totale), qte_rebut: String(row.qte_rebut), arrets: (row.arrets || []).map(a => ligne({ ...a, minutes: String(a.minutes) })) };
}

export default function EntryForm({ api, context, row, initial, onClose, onSaved }) {
  const [d, setD] = useState(() => depart(row, context, initial));
  const [memoriser, setMemoriser] = useState(true);
  const [liens, setLiens] = useState({ evenements: [], operating: null });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = patch => setD(current => ({ ...current, ...patch }));

  // Machines critiques proposées en premier ; une machine devenue inactive reste affichée en modification.
  const machines = useMemo(() => {
    const list = [...context.machines].sort((a, b) => Number(b.critique) - Number(a.critique));
    return row && !list.some(m => m.tag === row.machine_tag) ? [{ tag: row.machine_tag, designation: "", unite: row.unite }, ...list] : list;
  }, [context, row]);
  const unite = machines.find(m => m.tag === d.machine_tag)?.unite || "";
  const cadences = context.cadences.filter(c => c.machine_tag === d.machine_tag);
  const connue = cadences.find(c => c.produit.toLowerCase() === d.produit.trim().toLowerCase());
  const appliquer = c => c ? { cadence: arrondi(cadenceAffichee(c)), cadence_base: c.cadence_base, unite_comptee: c.unite_comptee } : {};
  const choisirProduit = produit => set({ produit, ...appliquer(cadences.find(c => c.produit.toLowerCase() === produit.trim().toLowerCase())) });
  const choisirMachine = machine => {
    const siennes = context.cadences.filter(c => c.machine_tag === machine?.tag);
    const meme = siennes.find(c => c.produit.toLowerCase() === d.produit.trim().toLowerCase()) || (!d.produit.trim() && siennes.length === 1 ? siennes[0] : null);
    // Un nom écrit à la main n'est pas remplacé.
    const auto = !d.responsable.trim() || d.responsable === responsableDe(context, unite);
    set({ machine_tag: machine?.tag || "", ...(auto ? { responsable: responsableDe(context, machine?.unite) } : {}), ...(meme ? { produit: meme.produit, ...appliquer(meme) } : {}) });
  };

  useEffect(() => {
    setLiens({ evenements: [], operating: null });
    if (!d.machine_tag || !d.date_jour) return undefined;
    let actif = true;
    api("/api/production/evenements?machine=" + encodeURIComponent(d.machine_tag) + "&date=" + d.date_jour).then(r => { if (actif) setLiens(r); }).catch(() => {});
    return () => { actif = false; };
  }, [api, d.machine_tag, d.date_jour]);

  const envoi = {
    date_jour: d.date_jour, equipe: d.equipe, heure_debut: d.heure_debut, exclus: d.exclus, responsable: d.responsable, machine_tag: d.machine_tag, produit: d.produit, lot: d.lot, unite_comptee: d.unite_comptee, cadence_base: d.cadence_base,
    cadence_heure: d.cadence === "" ? "" : Number(d.cadence) * (d.cadence_base === "min" ? 60 : 1), minutes_ouverture: Number(d.heures || 0) * 60 + Number(d.minutes || 0),
    arrets: d.arrets.map(({ motif, minutes }) => ({ motif, minutes })), qte_totale: d.qte_totale, qte_rebut: d.qte_rebut, commentaire: d.commentaire
  };
  const controle = lireSaisie(envoi, context.aujourdhui);
  const auto = arretsAuto(envoi, liens.evenements);
  const resultat = controle.row ? calculer({ ...controle.row, auto }) : null;
  const doublon = auto.find(a => a.compte && d.arrets.some(m => m.motif === a.motif));
  const basculer = ref => set({ exclus: d.exclus.includes(ref) ? d.exclus.filter(x => x !== ref) : [...d.exclus, ref] });
  const arret = (key, patch) => set({ arrets: d.arrets.map(a => a.key === key ? { ...a, ...patch } : a) });

  const save = async event => {
    event.preventDefault();
    if (saving) return;
    if (controle.error) return setError(controle.error);
    setError(""); setSaving(true);
    try {
      await api("/api/production/saisies" + (row ? "/" + row.id : ""), { method: row ? "PUT" : "POST", body: JSON.stringify({ ...envoi, memoriser: memoriser && !connue }) });
      onSaved();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  return <div className="modalBack"><form className="modal trs-modal" onSubmit={save}>
    <div className="modalHead"><h3>{row ? "Modifier la saisie" : "Nouvelle saisie de production"}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X /></button></div>

    <div className="formGrid trs-form">
      <label>Date<input required type="date" max={context.aujourdhui} value={d.date_jour} onChange={e => set({ date_jour: e.target.value })} />{d.equipe === "nuit" && <small>Date du début du poste de nuit</small>}</label>
      <label>Équipe<select value={d.equipe} onChange={e => set({ equipe: e.target.value, heure_debut: context.equipes[e.target.value] })}>{EQUIPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <div className="trs-field wide"><span>Machine</span><MachineCombo machines={machines} value={d.machine_tag} onSelect={choisirMachine} /></div>
      <label>Unité<input readOnly tabIndex={-1} value={unite ? localisationName(unite, { withSite: true }) : ""} placeholder="Remplie avec la machine" /></label>
      <label>Responsable production<input maxLength={120} data-i18n-skip="" value={d.responsable} onChange={e => set({ responsable: e.target.value })} />{d.machine_tag && !d.responsable.trim() && <small>À définir pour cette unité dans Paramètres</small>}</label>
      <label>Produit<input required list="trs-produits" maxLength={160} data-i18n-skip="" value={d.produit} onChange={e => choisirProduit(e.target.value)} /><datalist id="trs-produits">{cadences.map(c => <option key={c.id} value={c.produit} />)}</datalist></label>
      <label>N° de lot (facultatif)<input maxLength={80} value={d.lot} onChange={e => set({ lot: e.target.value })} /></label>
      <div className="trs-field"><span>Cadence nominale</span><div className="trs-pair"><input required type="number" inputMode="decimal" min="0" step="any" aria-label="Cadence nominale" value={d.cadence} onChange={e => set({ cadence: e.target.value })} /><select aria-label="Base de la cadence" value={d.cadence_base} onChange={e => set({ cadence_base: e.target.value })}><option value="h">par heure</option><option value="min">par minute</option></select></div></div>
      <label>Unité comptée<select value={d.unite_comptee} onChange={e => set({ unite_comptee: e.target.value })}>{UNITES_COMPTEES.map(u => <option key={u} value={u}>{u}</option>)}</select></label>
      {d.machine_tag && d.produit.trim() && !connue && <label className="trs-check wide"><input type="checkbox" checked={memoriser} onChange={e => setMemoriser(e.target.checked)} /><span>Mémoriser cette cadence pour ce produit et cette machine</span></label>}
      <label>Heure de début du poste<input required type="time" value={d.heure_debut} onChange={e => set({ heure_debut: e.target.value })} /></label>
      <div className="trs-field"><span>Temps d’ouverture du poste</span><div className="trs-pair"><span className="trs-unit"><input required type="number" inputMode="numeric" min="0" max="24" aria-label="Heures" value={d.heures} onChange={e => set({ heures: e.target.value })} /><i>h</i></span><span className="trs-unit"><input type="number" inputMode="numeric" min="0" max="59" aria-label="Minutes" value={d.minutes} onChange={e => set({ minutes: e.target.value })} /><i>min</i></span></div></div>
    </div>

    <fieldset className="trs-stops"><legend>Arrêts pendant le poste</legend>
      {auto.length > 0 && <div className="trs-auto"><span>Repris automatiquement des pannes et des PM</span>{auto.map(a => <label key={a.ref} className={a.compte ? "" : "off"}>
        <input type="checkbox" checked={a.compte} disabled={a.inconnu} onChange={() => basculer(a.ref)} />{a.type === "wo" ? <Wrench aria-hidden="true" /> : <CalendarCheck aria-hidden="true" />}
        <span data-i18n-skip=""><b>{a.titre}</b> {a.detail}</span><b>{a.inconnu ? "Durée inconnue" : duree(a.minutes)}</b></label>)}</div>}
      {doublon && <small className="trs-warn">Ce motif est déjà repris automatiquement : ajoutez une ligne seulement pour un autre arrêt.</small>}
      {d.arrets.map(a => <div className="trs-stop" key={a.key}>
        <select required aria-label="Motif de l’arrêt" value={a.motif} onChange={e => arret(a.key, { motif: e.target.value})}><option value="">Motif de l’arrêt…</option>
          {[[false, "Non planifiés (font baisser le TRS)"], [true, "Planifiés (hors TRS)"]].map(([planifie, titre]) => <optgroup key={titre} label={titre}>{MOTIFS.filter(m => m[2] === planifie).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>)}</select>
        <span className="trs-unit"><input required type="number" inputMode="numeric" min="1" max="1440" step="1" aria-label="Durée en minutes" value={a.minutes} onChange={e => arret(a.key, { minutes: e.target.value })} /><i>min</i></span>
        <button type="button" className="trs-del" title="Supprimer la ligne" aria-label="Supprimer la ligne" onClick={() => set({ arrets: d.arrets.filter(x => x.key !== a.key) })}><Trash2 /></button>
      </div>)}
      <button type="button" className="trs-add" disabled={d.arrets.length >= MAX_ARRETS} onClick={() => set({ arrets: [...d.arrets, ligne()] })}><Plus /> Ajouter un arrêt</button>
      {liens.operating !== null && <small><span>Operating Time ce jour :</span> <b>{duree(liens.operating * 60)}</b> <span>de marche pour cette machine</span></small>}
    </fieldset>

    <div className="formGrid trs-form">
      <label>Quantité totale produite<input required type="number" inputMode="decimal" min="0" step="any" value={d.qte_totale} onChange={e => set({ qte_totale: e.target.value })} /><small>Bons et rebuts ensemble</small></label>
      <label>Dont rebuts<input type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={d.qte_rebut} onChange={e => set({ qte_rebut: e.target.value })} /></label>
      <label className="wide">Commentaire<textarea rows={2} maxLength={2000} value={d.commentaire} onChange={e => set({ commentaire: e.target.value })} /></label>
    </div>

    <div className="trs-live" aria-live="polite">{[["Disponibilité", resultat?.disponibilite], ["Performance", resultat?.performance], ["Qualité", resultat?.qualite], ["TRS", resultat?.trs]].map(([label, value]) => <div key={label}><span>{label}</span><b>{pct(value)}</b></div>)}
      {resultat?.performance > 1.005 && <p>Performance au-dessus de 100 % : vérifiez la cadence et la quantité.</p>}</div>
    {error && <div className="formError" role="alert">{error}</div>}
    <div className="modalActions"><button type="button" onClick={onClose}>Annuler</button><button className="primary" type="submit" disabled={saving}><Save /> {saving ? "Enregistrement..." : "Enregistrer"}</button></div>
  </form></div>;
}
