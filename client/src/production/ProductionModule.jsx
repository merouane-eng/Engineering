import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, ClipboardList, FileSpreadsheet, Gauge, Info, Pencil, Plus, RotateCcw, SearchCheck, Settings, Timer, Trash2 } from "lucide-react";
import ModuleHead from "../layout/ModuleHead.jsx";
import LocalisationOptions from "../LocalisationOptions.jsx";
import { localisationName, sortLocalisations } from "../locationModel.js";
import { usePager, Pager } from "../table/Pager.jsx";
import { translateText } from "../i18nLookup.js";
import { EQUIPES, calculer, cumuler, decaler, equipeLabel, grouper, isoLocal, nbJours, periode, pertesParMotif } from "./trsModel.js";
import { cadenceTexte, dateCourte, duree, langueCourte, maintenant, nombre, pct } from "./format.js";
import { Cascade, Courbe, Equation, Motifs } from "./charts.jsx";
import EntryForm from "./EntryForm.jsx";
import { constats, controles } from "./analyse.js";
import { Constats, Controles } from "./AnalyseTRS.jsx";
import Parametres from "./Parametres.jsx";
import { CadenceForm, ObjectifForm } from "./SettingsForms.jsx";
import { trsSheets } from "./trsExcel.js";
import { downloadXlsx } from "../excel/workbook.js";
import { excelText } from "../excel/excelI18n.js";
import "./production.css";

const ONGLETS = [["tableau", "Tableau de bord", BarChart3], ["saisies", "Saisies", ClipboardList], ["controles", "À vérifier", SearchCheck], ["cadences", "Cadences", Gauge], ["parametres", "Paramètres", Settings]];
const PERIODES = [["jour", "Aujourd’hui"], ["7j", "7 derniers jours"], ["30j", "30 derniers jours"], ["mois", "Ce mois-ci"], ["12m", "12 derniers mois"], ["perso", "Dates au choix"]];
const FILTRES = { periode: "30j", du: "", au: "", unite: "", machine: "", equipe: "" };

export default function ProductionModule({ api }) {
  const [context, setContext] = useState(null);
  const [rows, setRows] = useState([]);
  const [liens, setLiens] = useState({ operating: [], suivies: [], pmRetard: [] }); // autres modules, lecture seule
  const [charge, setCharge] = useState("");       // période déjà chargée
  const [error, setError] = useState("");
  const [tab, setTab] = useState("tableau");
  const [filtres, setFiltres] = useState(FILTRES);
  const [form, setForm] = useState(null);         // { type, row }
  const demande = useRef(0);

  const jour = context?.aujourdhui || isoLocal(new Date());
  const plage = periode(filtres.periode, jour, filtres.du, filtres.au);
  const du = plage?.du, au = plage?.au;

  const loadContext = useCallback(() => api("/api/production/context").then(setContext), [api]);
  // Les saisies sont lues sur deux périodes : celle choisie et celle d'avant, pour l'écart.
  const loadRows = useCallback(async () => {
    if (!du) return;
    const numero = ++demande.current;
    const result = await api("/api/production/saisies?du=" + decaler(du, -nbJours(du, au)) + "&au=" + au);
    if (numero === demande.current) { setRows(result.saisies); setLiens(result); setCharge(du + au); }
  }, [api, du, au]);
  const refaire = useCallback(async action => { setError(""); try { await action(); } catch (e) { setError(e.message || "Chargement impossible"); } }, []);
  useEffect(() => { refaire(loadContext); }, [loadContext, refaire]);
  useEffect(() => { if (context) refaire(loadRows); }, [Boolean(context), loadRows, refaire]);

  const set = patch => setFiltres(f => ({ ...f, ...patch }));
  const visibles = useMemo(() => rows.filter(r => (!filtres.unite || r.unite === filtres.unite) && (!filtres.machine || r.machine_tag === filtres.machine) && (!filtres.equipe || r.equipe === filtres.equipe)), [rows, filtres.unite, filtres.machine, filtres.equipe]);
  const actuelles = useMemo(() => du ? visibles.filter(r => r.date_jour >= du && r.date_jour <= au) : [], [visibles, du, au]);
  const avant = useMemo(() => du ? cumuler(visibles.filter(r => r.date_jour < du)) : null, [visibles, du]);

  const parc = context?.machines || [], role = context?.moi.role, peutSaisir = role === "admin" || role === "responsable";
  const nomMachine = useMemo(() => new Map(parc.map(m => [m.tag, m.designation])), [context]);
  const localisations = useMemo(() => sortLocalisations([...new Set(parc.map(m => m.unite))]), [context]);
  const machinesFiltre = useMemo(() => {
    const tags = new Set([...rows.map(r => r.machine_tag), ...(context?.cadences || []).map(c => c.machine_tag)]);
    return parc.filter(m => tags.has(m.tag) && (!filtres.unite || m.unite === filtres.unite));
  }, [context, rows, filtres.unite]);

  const analyse = useMemo(() => context ? constats(actuelles, avant, { objectif: context.objectif, pmRetard: liens.pmRetard }) : [], [actuelles, avant, context, liens]);
  // Calculés sur toutes les équipes : un poste masqué par un filtre n'est pas un poste oublié.
  const aVerifier = useMemo(() => {
    if (!du) return [];
    const unites = new Map(parc.map(m => [m.tag, m.unite]));
    return controles(rows, { operating: liens.operating, suivies: new Set(liens.suivies.filter(tag => unites.has(tag))) }).filter(v => {
      const machine = v.machine || v.row.machine_tag, date = v.date || v.row.date_jour;
      return date >= du && date <= au && (!filtres.machine || machine === filtres.machine) && (!filtres.unite || (v.row?.unite || unites.get(machine)) === filtres.unite) && (!filtres.equipe || !v.row || v.row.equipe === filtres.equipe);
    }).sort((a, b) => (b.date || b.row.date_jour).localeCompare(a.date || a.row.date_jour));
  }, [rows, liens, context, du, au, filtres.unite, filtres.machine, filtres.equipe]);
  const enregistre = async () => { setForm(null); await refaire(() => Promise.all([loadContext(), loadRows()])); };
  const supprimer = async (chemin, question) => {
    if (!window.confirm(translateText(question))) return;
    await refaire(async () => { await api(chemin, { method: "DELETE" }); await Promise.all([loadContext(), loadRows()]); });
  };
  const reglage = tab === "cadences" || tab === "parametres";
  const pret = context && (!plage || charge === du + au);
  // Rapport complet de la période, avec les filtres affichés.
  const exporter = () => {
    try {
      setError("");
      const t = excelText(langueCourte());
      const perimetre = [filtres.unite ? localisationName(filtres.unite) : "Toutes les localisations", filtres.machine || "Toutes les machines", filtres.equipe ? equipeLabel(filtres.equipe) : "Toutes les équipes"].map(t).join(" / ");
      downloadXlsx("SOPHAL_GMAO_TRS_" + du + "_" + au + ".xlsx", trsSheets({ rows: actuelles, avant, plage, objectif: context.objectif, nomMachine, filtres: perimetre, exportedAt: maintenant(), t }));
    } catch (e) { console.error("[production] export Excel :", e); setError("L’export Excel a échoué. Réessayez."); }
  };

  return <div className="trs">
    <ModuleHead module="production" title="Production" subtitle="Taux de rendement synthétique (TRS) des machines, par équipe et par produit.">
      {!reglage && <button type="button" disabled={!pret || !actuelles.length} onClick={exporter}><FileSpreadsheet size={16} /> Exporter Excel</button>}
      {(!context || peutSaisir) && <button type="button" disabled={!context} onClick={() => setForm({ type: "saisie" })}><Plus size={16} /> Nouvelle saisie</button>}
    </ModuleHead>
    <div className="trs-tabs" role="tablist" aria-label="Production">
      {ONGLETS.filter(([id]) => id !== "parametres" || role === "admin").map(([id, label, Icon]) => <button type="button" role="tab" key={id} aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}><Icon /><span>{label}</span>{id === "controles" && pret && aVerifier.length > 0 && <b className="trs-nb">{aVerifier.length}</b>}</button>)}
    </div>
    {error && <div className="formError" role="alert"><span>{error}</span> <button type="button" onClick={() => refaire(async () => { await loadContext(); await loadRows(); })}>Réessayer</button></div>}

    {!reglage && <section className="bl-filters trs-filters">
      <div className="bl-filter"><label htmlFor="trs-periode">Période</label><select id="trs-periode" value={filtres.periode} onChange={e => set({ periode: e.target.value, ...(e.target.value === "perso" ? { du: du || jour, au: au || jour } : {}) })}>{PERIODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      {filtres.periode === "perso" && <><div className="bl-filter"><label htmlFor="trs-du">Du</label><input id="trs-du" type="date" max={filtres.au || jour} value={filtres.du} onChange={e => set({ du: e.target.value })} /></div>
        <div className="bl-filter"><label htmlFor="trs-au">Au</label><input id="trs-au" type="date" min={filtres.du} max={jour} value={filtres.au} onChange={e => set({ au: e.target.value })} /></div></>}
      <div className="bl-filter"><label htmlFor="trs-unite">Localisation</label><select id="trs-unite" value={filtres.unite} onChange={e => set({ unite: e.target.value, machine: "" })}><option value="">Toutes les localisations</option><LocalisationOptions codes={localisations} /></select></div>
      <div className="bl-filter bl-filterWide"><label htmlFor="trs-machine">Machine</label><select id="trs-machine" value={filtres.machine} onChange={e => set({ machine: e.target.value })}><option value="">Toutes les machines</option>{machinesFiltre.map(m => <option key={m.tag} value={m.tag} data-i18n-skip="">{m.tag} — {m.designation}</option>)}</select></div>
      <div className="bl-filter"><label htmlFor="trs-equipe">Équipe</label><select id="trs-equipe" value={filtres.equipe} onChange={e => set({ equipe: e.target.value })}><option value="">Toutes les équipes</option>{EQUIPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      <button type="button" className="bl-reset" onClick={() => setFiltres(FILTRES)}><RotateCcw /> Réinitialiser</button>
    </section>}

    {!reglage && !plage ? <div className="trs-empty"><strong>Choisissez une date de début et une date de fin</strong><span>La période peut couvrir un an au maximum.</span></div>
      : !pret ? (error ? null : <div className="trs-skel" aria-busy="true" />)
      : tab === "tableau" ? <Tableau analyse={analyse} peutSaisir={peutSaisir} admin={role === "admin"} rows={actuelles} avant={avant} plage={plage} objectif={context.objectif} nomMachine={nomMachine}
          onMachine={tag => set({ machine: tag })} onAjouter={() => setForm({ type: "saisie" })} onObjectif={() => setForm({ type: "objectif" })} />
      : tab === "saisies" ? <Saisies peutSaisir={peutSaisir} rows={actuelles} nomMachine={nomMachine} objectif={context.objectif} filtre={JSON.stringify(filtres)}
          onModifier={row => setForm({ type: "saisie", row })} onSupprimer={row => supprimer("/api/production/saisies/" + row.id, "Supprimer cette saisie de production ? Cette action est définitive.")} />
      : tab === "controles" ? <Controles items={aVerifier} peutSaisir={peutSaisir} filtre={JSON.stringify(filtres)} onModifier={row => setForm({ type: "saisie", row })} onAjouter={initial => setForm({ type: "saisie", initial })} />
      : tab === "parametres" ? <Parametres api={api} context={context} unites={localisations} onSaved={loadContext} />
      : <Cadences peutSaisir={peutSaisir} rows={context.cadences} nomMachine={nomMachine} onAjouter={() => setForm({ type: "cadence" })} onModifier={row => setForm({ type: "cadence", row })}
          onSupprimer={row => supprimer("/api/production/cadences/" + row.id, "Supprimer cette cadence ? Les saisies déjà enregistrées gardent leur TRS.")} />}

    {form?.type === "saisie" && <EntryForm api={api} context={context} row={form.row} initial={form.initial} onClose={() => setForm(null)} onSaved={enregistre} />}
    {form?.type === "cadence" && <CadenceForm api={api} context={context} row={form.row} onClose={() => setForm(null)} onSaved={enregistre} />}
    {form?.type === "objectif" && <ObjectifForm api={api} objectif={context.objectif} onClose={() => setForm(null)} onSaved={enregistre} />}
  </div>;
}

function Tableau({ analyse, peutSaisir, admin, rows, avant, plage, objectif, nomMachine, onMachine, onAjouter, onObjectif }) {
  const total = useMemo(() => cumuler(rows), [rows]);
  const machines = useMemo(() => grouper(rows, r => r.machine_tag).sort((a, b) => (a.trs ?? 9) - (b.trs ?? 9)), [rows]);
  if (!rows.length) return <div className="trs-empty">
    <Timer aria-hidden="true" /><strong>Aucune production enregistrée sur cette période</strong>
    <span>Ajoutez une saisie par machine et par équipe : temps d’ouverture, arrêts, quantité produite et rebuts. Le TRS se calcule tout seul.</span>
    {peutSaisir && <button type="button" className="primary" onClick={onAjouter}><Plus /> Nouvelle saisie</button>}
  </div>;
  return <>
    <Equation total={total} avant={avant} objectif={objectif} onObjectif={admin ? onObjectif : null} />
    <Constats items={analyse} />
    {total.performance > 1.005 && <p className="trs-note"><Info aria-hidden="true" /><span>La performance dépasse 100 % : la cadence nominale d’au moins un produit est trop basse, ou une quantité est fausse.</span></p>}
    <div className="trs-grid">
      <article className="trs-card"><h2>Où passe le temps</h2><p>Du temps d’ouverture au temps vraiment utile.</p><Cascade total={total} /></article>
      <article className="trs-card"><h2>Arrêts non planifiés</h2><p>Les motifs qui font baisser la disponibilité.</p><Motifs items={pertesParMotif(rows)} /></article>
    </div>
    <article className="trs-card"><h2>Évolution du TRS</h2><Courbe rows={rows} plage={plage} objectif={objectif} /></article>
    <h2 className="trs-title">TRS par machine</h2>
    <div className="tableWrap trs-table"><table>
      <thead><tr><th>Machine</th><th>TRS</th><th className="n">Disponibilité</th><th className="n">Performance</th><th className="n">Qualité</th><th className="n">Temps requis</th><th className="n">Arrêts non planifiés</th></tr></thead>
      <tbody>{machines.map(m => <tr key={m.key}>
        <td><button type="button" className="trs-link" onClick={() => onMachine(m.key)} data-i18n-skip=""><b>{m.key}</b><small>{nomMachine.get(m.key) || ""}</small></button></td>
        <td><TrsBar value={m.trs} objectif={objectif} /></td><td className="n">{pct(m.disponibilite)}</td><td className="n">{pct(m.performance)}</td><td className="n">{pct(m.qualite)}</td><td className="n">{duree(m.requis)}</td><td className="n">{duree(m.subi)}</td>
      </tr>)}</tbody>
    </table></div>
  </>;
}

export function TrsBar({ value, objectif }) {
  const etat = value === null ? "" : value * 100 >= objectif ? " ok" : "";
  return <span className={"trs-bar" + etat}><b>{pct(value)}</b><i aria-hidden="true"><u style={{ width: Math.min(100, (value || 0) * 100) + "%" }} /><s style={{ left: objectif + "%" }} /></i></span>;
}

function Saisies({ peutSaisir, rows, nomMachine, objectif, filtre, onModifier, onSupprimer }) {
  const page = usePager(rows, { resetKey: filtre });
  if (!rows.length) return <div className="trs-empty"><ClipboardList aria-hidden="true" /><strong>Aucune saisie sur cette période</strong><span>Changez la période ou les filtres, ou ajoutez une saisie.</span></div>;
  return <><div className="tableWrap trs-table"><table>
    <thead><tr><th>Date</th><th>Machine</th><th>Responsable</th><th>Produit et lot</th><th>TRS</th><th className="n">Temps de marche</th><th className="n">Quantité</th><th className="n">Rebuts</th><th><span className="trs-sr">Actions</span></th></tr></thead>
    <tbody>{page.visible.map(row => { const c = calculer(row); return <tr key={row.id} title={row.modifie_par || row.cree_par || undefined}>
      <td className="nw">{dateCourte(row.date_jour)}<small className="trs-sub">{equipeLabel(row.equipe)}</small></td>
      <td data-i18n-skip="" title={nomMachine.get(row.machine_tag)}><b>{row.machine_tag}</b><small className="trs-sub">{localisationName(row.unite)}</small></td>
      <td data-i18n-skip="">{row.responsable || "—"}</td>
      <td data-i18n-skip="">{row.produit}{row.lot && <small className="trs-sub">{row.lot}</small>}</td>
      <td><TrsBar value={c.trs} objectif={objectif} /></td><td className="n">{duree(c.marche)}</td>
      <td className="n"><span>{nombre(row.qte_totale)}</span> <span>{row.unite_comptee}</span></td><td className="n">{nombre(row.qte_rebut)}</td>
      <td className="trs-actions">{peutSaisir && <><button type="button" title="Modifier" aria-label="Modifier" onClick={() => onModifier(row)}><Pencil /></button><button type="button" title="Supprimer" aria-label="Supprimer" className="bad" onClick={() => onSupprimer(row)}><Trash2 /></button></>}</td>
    </tr>; })}</tbody>
  </table></div><Pager state={page} unit="saisie(s)" /></>;
}

function Cadences({ peutSaisir, rows, nomMachine, onAjouter, onModifier, onSupprimer }) {
  const page = usePager(rows);
  return <>
    <div className="trs-bandeau"><p>La cadence nominale est la vitesse prévue de la machine pour un produit. Elle se propose toute seule dans les nouvelles saisies ; la modifier ne change pas les saisies déjà enregistrées.</p>{peutSaisir && <button type="button" className="primary" onClick={onAjouter}><Plus /> Ajouter une cadence</button>}</div>
    {rows.length ? <><div className="tableWrap trs-table"><table>
      <thead><tr><th>Machine</th><th>Produit</th><th className="n">Cadence nominale</th><th>Modifié par</th><th><span className="trs-sr">Actions</span></th></tr></thead>
      <tbody>{page.visible.map(row => <tr key={row.id}><td data-i18n-skip=""><b>{row.machine_tag}</b><small className="trs-sub">{nomMachine.get(row.machine_tag) || ""}</small></td><td data-i18n-skip="">{row.produit}</td><td className="n"><span>{cadenceTexte(row)}</span> <span>{row.unite_comptee}</span> <span>{row.cadence_base === "min" ? "par minute" : "par heure"}</span></td><td data-i18n-skip="">{row.modifie_par || "—"}</td>
        <td className="trs-actions">{peutSaisir && <><button type="button" title="Modifier" aria-label="Modifier" onClick={() => onModifier(row)}><Pencil /></button><button type="button" title="Supprimer" aria-label="Supprimer" className="bad" onClick={() => onSupprimer(row)}><Trash2 /></button></>}</td></tr>)}</tbody>
    </table></div><Pager state={page} unit="cadence(s)" /></>
      : <div className="trs-empty"><Gauge aria-hidden="true" /><strong>Aucune cadence enregistrée</strong><span>Ajoutez-en une ici, ou laissez cochée « Mémoriser cette cadence » pendant une saisie.</span></div>}
  </>;
}
