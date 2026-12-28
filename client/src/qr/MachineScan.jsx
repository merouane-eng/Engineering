import { Paged } from "../table/Pager.jsx";
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarCheck, CalendarClock, CheckCircle2, ChevronRight, ClipboardList, FileText, Gauge, History, Link2, PackagePlus, Plus, Printer,
  Search, ShieldAlert, Star, Timer, Trash2, Wrench, X, Boxes, Activity } from "lucide-react";
import { permissionAllowed, permittedModule } from "../accessPolicy.js";
import { localisationName } from "../locationModel.js";
import { isClosedPanne } from "../panneStatus.js";
import { pmToleranceEnd } from "../pmCalendarModel.js";
import { BonForm } from "../stock/StockBons.jsx";
import { fmt, matches, norm } from "../stock/stockShared.jsx";
import { printMachineReport, PERIODS } from "./machineReport.js";
import "./qr.css";
import "./machineScan.css";
import "../stock/stock.css";

const minutes = v => { const n = Number(v); if (!Number.isFinite(n) || n <= 0) return "—"; const h = Math.floor(n / 60), m = Math.round(n % 60); return h ? h + " h" + (m ? " " + String(m).padStart(2, "0") : "") : m + " min"; };
const hours = h => h == null ? "—" : h >= 48 ? Math.round(h / 24) + " j" : h + " h";
const dfr = v => { const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? " " + m[4] + ":" + m[5] : ""}` : (v || "—"); };
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/* Scan intelligent : fiche ouverte par le QR code d'une machine. */
export default function MachineScan({ tag, user, api, onClose, onNavigate }) {
  const [dossier, setDossier] = useState(null);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [parts, setParts] = useState({ historique: [], referentiel: [], lignes: [] });
  const [stock, setStock] = useState({ ctx: null, compat: [], pieces: null });
  const [tab, setTab] = useState("pieces");
  const [pmView, setPmView] = useState("prevues");
  const [modal, setModal] = useState(null);

  const canParts = ["machines", "saisie", "pm", "liste"].some(m => permittedModule(user, m));
  const canAddRef = permissionAllowed(user, "machines", "edit");
  const canPanne = permittedModule(user, "saisie") && permissionAllowed(user, "saisie", "create");
  const canPmModule = permittedModule(user, "pm");
  const canStock = permittedModule(user, "stock");

  const loadParts = () => canParts ? api("/api/machine-pieces/choix?machine=" + encodeURIComponent(tag)).then(setParts).catch(() => {}) : null;
  const loadCompat = () => api("/api/stock/machine/" + encodeURIComponent(tag)).then(compat => setStock(s => ({ ...s, compat }))).catch(() => {});
  const loadPieces = () => stock.pieces ? Promise.resolve(stock.pieces) : api("/api/stock/pieces").then(p => { const list = p.filter(x => x.actif !== false); setStock(s => ({ ...s, pieces: list })); return list; });

  useEffect(() => {
    let alive = true;
    api("/api/machines/" + encodeURIComponent(tag) + "/dossier").then(d => { if (alive) { setDossier(d); setState("ready"); } })
      .catch(e => { if (alive) { setError(e.message); setState("missing"); } });
    loadParts();
    if (canStock) api("/api/stock/context").then(ctx => { if (!alive) return; setStock(s => ({ ...s, ctx })); if (ctx.droits.stock.view) loadCompat(); }).catch(() => {});
    return () => { alive = false; };
  }, [tag]);

  const ctx = stock.ctx;
  const canRequest = Boolean(ctx?.droits?.stock_bons?.create);
  const canLink = Boolean(ctx?.droits?.stock?.edit);

  // Pièces du stock déjà utilisées sur la machine (historique / référentiel) mais pas encore déclarées compatibles.
  const suggestions = useMemo(() => {
    if (!stock.pieces || !canLink) return [];
    const linked = new Set(stock.compat.map(p => p.id));
    const keys = new Map();
    for (const r of [...parts.historique, ...parts.referentiel]) { const k = norm(r.reference).trim(); if (k && !["na", "n/a", "-"].includes(k)) keys.set(k, r); }
    return stock.pieces.filter(p => !linked.has(p.id) && [p.reference, p.ref_fabricant].some(v => keys.has(norm(v).trim()))).slice(0, 6);
  }, [stock.pieces, stock.compat, parts, canLink]);
  useEffect(() => { if (canLink && tab === "pieces" && !stock.pieces) loadPieces().catch(() => {}); }, [canLink, tab]);

  const linkPiece = async (piece, extra = {}) => {
    try { await api("/api/stock/pieces/" + piece.id + "/machines", { method: "POST", body: JSON.stringify({ machine_tag: dossier.machine.tag, ...extra }) });
      setNotice(piece.reference + " ajoutée aux pièces compatibles."); setModal(null); loadCompat(); } catch (e) { setError(e.message); }
  };
  const unlink = async p => {
    if (!window.confirm("Retirer " + p.reference + " des pièces compatibles de " + dossier.machine.tag + " ?")) return;
    try { await api("/api/stock/piece-machines/" + p.lien_id, { method: "DELETE" }); loadCompat(); } catch (e) { setError(e.message); }
  };
  const requestPart = async piece => {
    try { const pieces = await loadPieces(); setModal({ type: "bon", piece_id: piece?.id, pieces }); } catch (e) { setError(e.message); }
  };
  const addRef = async form => {
    try { await api("/api/machine-pieces/referentiel", { method: "POST", body: JSON.stringify({ ...form, machine: dossier.machine.tag }) });
      setModal(null); setTab("referentiel"); loadParts(); } catch (e) { setError(e.message); }
  };

  if (state === "loading") return <div className="ms-page"><div className="ms-skel hero" /><div className="ms-skel row" /><div className="ms-skel tall" /></div>;
  if (state === "missing") return <div className="ms-page"><div className="ms-card ms-center">
    <h2>Machine {tag} introuvable</h2><p>Elle n'existe pas ou n'est pas dans votre périmètre (localisation / département).</p>
    {error && <p className="ms-error">{error}</p>}<button type="button" className="primary" onClick={onClose}>Ouvrir l'application</button></div></div>;

  const { machine, kpis: k, alertes, droits, pm, pannes, aujourdhui: today } = dossier;
  const inactive = machine.actif === false || machine.actif === 0;
  const health = alertes.some(a => a.niveau === "haute") ? ["crit", "Action requise", ShieldAlert] : alertes.length ? ["warn", "À surveiller", AlertTriangle] : ["ok", "Aucune alerte", CheckCircle2];
  const HealthIcon = health[2];
  const isLate = p => pmToleranceEnd(p) < today;
  const late = pm.prevues.filter(isLate);
  const maxBar = Math.max(1, ...k.mois.map(m => m.pannes));
  const openWo = pannes.filter(p => !isClosedPanne(p.statut));
  const tabs = [
    ["pieces", "Pièces compatibles", stock.compat.length, ctx?.droits?.stock?.view],
    ["pm", "PM", pm.prevues.length + pm.realisees.length, droits.pm],
    ["pannes", "Pannes", pannes.length, droits.pannes],
    ["conso", "Pièces consommées", parts.lignes.length, canParts],
    ["referentiel", "Référentiel", parts.referentiel.length, canParts]].filter(t => t[3]);
  const activeTab = tabs.some(t => t[0] === tab) ? tab : tabs[0]?.[0];

  return <div className="ms-page">
    <section className="ms-hero">
      <div className="ms-heroMain">
        <span className="ms-eyebrow">SCAN MACHINE · QR CODE</span>
        <h1>{machine.tag}</h1><p>{machine.designation || "Machine sans désignation"}</p>
        <div className="ms-meta"><span>{localisationName(machine.unite, { withSite: true }) || machine.unite}</span>{machine.zone && <span>{machine.zone}</span>}{machine.departement && <span>{machine.departement}</span>}
          <span className={inactive ? "off" : "on"}>{inactive ? "Inactive" : "En service"}</span></div>
      </div>
      <div className="ms-heroSide">
        <button type="button" className="ms-close" onClick={onClose} aria-label="Fermer la fiche"><X /> Fermer</button>
        <div className={"ms-health " + health[0]}><HealthIcon /><b>{health[1]}</b></div>
      </div>
    </section>

    {(error || notice) && <div className={error ? "ms-error" : "ms-ok"} role={error ? "alert" : "status"}><span>{error || notice}</span><button type="button" aria-label="Fermer" onClick={() => { setError(""); setNotice(""); }}><X /></button></div>}

    <section className="ms-actions">
      {canPanne && <button type="button" className="ms-action red" onClick={() => onNavigate("saisie", { machine: machine.tag, unite: machine.unite })}><Wrench /><b>Déclarer une panne</b><small>Saisie avec la machine déjà remplie</small></button>}
      {canRequest && <button type="button" className="ms-action blue" onClick={() => requestPart(null)}><PackagePlus /><b>Demander une pièce</b><small>{stock.compat.length ? stock.compat.length + " pièce(s) compatible(s) proposées" : "Bon de sortie pour cette machine"}</small></button>}
      {canPmModule && <button type="button" className="ms-action teal" onClick={() => onNavigate("pm", { query: machine.tag, status: "planned", label: "PM planifiées — " + machine.tag })}><CalendarCheck /><b>Réaliser une PM</b><small>{pm.prevues.length} prévue(s){late.length ? " · " + late.length + " en retard" : ""}</small></button>}
      <button type="button" className="ms-action slate" onClick={() => setModal({ type: "report", period: "12" })}><Printer /><b>Rapport machine</b><small>Historique imprimable ou PDF</small></button>
    </section>

    {alertes.length > 0 && <section className="ms-alerts">{alertes.map((a, i) => <div key={i} className={a.niveau}><AlertTriangle /><span>{a.texte}</span></div>)}</section>}

    {(droits.pannes || droits.pm) && <section className="ms-card">
      <div className="ms-cardHead"><Gauge /><div><h3>Indicateurs — 12 derniers mois</h3><p>Calculés sur les pannes et PM enregistrées pour {machine.tag}</p></div></div>
      <div className="ms-kpis">
        {droits.pannes && <><Kpi icon={Activity} label="Pannes" value={k.pannes} sub={k.derniere_panne ? "Dernière le " + dfr(k.derniere_panne.date) : "Aucune panne"} />
          <Kpi icon={Timer} label="Arrêt cumulé" value={minutes(k.arret_minutes)} sub={"MTTR " + minutes(k.mttr_minutes)} />
          <Kpi icon={History} label="MTBF" value={hours(k.mtbf_heures)} sub={k.mtbf_base === "marche" ? "Heures de marche ÷ pannes" : "Temps calendaire entre pannes"} />
          <Kpi icon={ClipboardList} label="WO ouverts" value={k.wo_ouverts} tone={k.wo_ouverts ? "crit" : ""} sub={k.wo_ouverts ? "À clôturer" : "Tous clôturés"} /></>}
        {droits.pm && <><Kpi icon={CalendarCheck} label="Conformité PM" value={k.conformite_pm == null ? "—" : k.conformite_pm + " %"} tone={k.conformite_pm != null && k.conformite_pm < 80 ? "warn" : ""} sub={k.pm_faites + " / " + k.pm_dues + " PM dues"} />
          <Kpi icon={CalendarClock} label="Prochaine PM" value={k.prochaine_pm ? dfr(k.prochaine_pm.date) : "—"} subTone={k.pm_en_retard ? "crit" : ""} sub={k.pm_en_retard ? k.pm_en_retard + " PM en retard" : k.prochaine_pm?.frequence || "Aucune planifiée"} /></>}
      </div>
      {droits.pannes && <div className="ms-bars" aria-label="Pannes par mois sur 12 mois">{k.mois.map(m => <div key={m.mois} title={m.pannes + " panne(s) · " + minutes(m.arret)}>
        <b>{m.pannes || ""}</b><span><i style={{ height: Math.max(m.pannes ? 8 : 3, m.pannes / maxBar * 100) + "%" }} className={m.pannes ? "" : "zero"} /></span><small>{MONTHS[Number(m.mois.slice(5)) - 1]}</small></div>)}</div>}
    </section>}

    {tabs.length > 0 && <section className="ms-card">
      <div className="ms-tabs" role="tablist">{tabs.map(([id, label, n]) => <button key={id} type="button" role="tab" aria-selected={activeTab === id} className={activeTab === id ? "active" : ""} onClick={() => setTab(id)}>{label} <b>{n}</b></button>)}</div>

      {activeTab === "pieces" && <div className="ms-tabBody">
        <div className="ms-tabTools"><p>Pièces du stock qui se montent sur {machine.tag}, avec la disponibilité en temps réel.</p>
          {canLink && <button type="button" className="ms-btn" onClick={() => loadPieces().then(() => setModal({ type: "link" })).catch(e => setError(e.message))}><Link2 /> Ajouter une pièce compatible</button>}</div>
        {suggestions.length > 0 && <div className="ms-suggest"><span><Star /> Déjà utilisées sur cette machine :</span>{suggestions.map(p => <button key={p.id} type="button" onClick={() => linkPiece(p)}><Plus />{p.reference}</button>)}</div>}
        {stock.compat.length ? <div className="ms-rows">{stock.compat.map(p => <div key={p.id} className="ms-part">
          <span className={"ms-stockDot " + (p.disponible > 0 ? (p.stock_min && p.disponible <= p.stock_min ? "warn" : "ok") : "bad")} />
          <div><b>{p.reference} {p.critique && <em className="ms-tag crit">Critique</em>}</b><small>{p.designation}{p.quantite_par_machine ? " · " + fmt(p.quantite_par_machine) + " par machine" : ""}{p.magasins?.length ? " · " + p.magasins.map(m => m.code).join(", ") : ""}</small></div>
          <strong className={p.disponible > 0 ? "pos" : "neg"}>{p.disponible > 0 ? fmt(p.disponible) + " " + (p.unite || "") : "Rupture"}</strong>
          {canRequest && <button type="button" className="ms-mini" onClick={() => requestPart(p)} aria-label={"Demander " + p.reference}><PackagePlus /><span>Demander</span></button>}
          {canLink && <button type="button" className="ms-icon" onClick={() => unlink(p)} aria-label={"Retirer " + p.reference}><Trash2 /></button>}
        </div>)}</div>
          : <p className="ms-empty"><Boxes />Aucune pièce compatible déclarée pour cette machine.{canLink ? " Ajoutez-en avec le bouton ci-dessus." : ""}</p>}
      </div>}

      {activeTab === "pm" && <div className="ms-tabBody">
        <div className="ms-seg" role="radiogroup">{[["prevues", "Prévues", pm.prevues.length], ["realisees", "Réalisées", pm.realisees.length]].map(([id, l, n]) =>
          <button key={id} type="button" role="radio" aria-checked={pmView === id} className={pmView === id ? "active" : ""} onClick={() => setPmView(id)}>{l} <b>{n}</b></button>)}</div>
        {pmView === "prevues" ? (pm.prevues.length ? <Paged rows={pm.prevues} unit="PM">{pageRows=><div className="ms-rows">{pageRows.map(p => <div key={p.id} className={isLate(p) ? "late" : ""}>
          <span className="ms-date"><b>{dfr(p.date_prevue).slice(0, 5)}</b><small>{p.date_prevue.slice(0, 4)}</small></span>
          <div><b>{p.frequence || "PM"}</b><small>{[p.service_intervenant, p.responsable && "Resp. " + p.responsable].filter(Boolean).join(" · ") || "—"}</small></div>
          {isLate(p) ? <em className="ms-tag crit">En retard</em> : p.date_prevue <= today ? <em className="ms-tag warn">Dans la tolérance</em> : <em className="ms-tag">Planifiée</em>}
          <button type="button" className="ms-icon" aria-label="Ouvrir dans le module PM" onClick={() => onNavigate("pm", { query: machine.tag, status: "planned", label: "PM planifiées — " + machine.tag })}><ChevronRight /></button>
        </div>)}</div>}</Paged> : <p className="ms-empty"><CalendarClock />Aucune PM planifiée.</p>)
          : (pm.realisees.length ? <Paged rows={pm.realisees} unit="PM">{pageRows=><div className="ms-rows">{pageRows.map(p => <div key={p.id}>
            <span className="ms-date done"><b>{dfr(p.realisation?.date_debut || p.date_prevue).slice(0, 5)}</b><small>{String(p.realisation?.date_debut || p.date_prevue).slice(0, 4)}</small></span>
            <div><b>{p.frequence || "PM"}</b><small>{[p.realisation?.technicien, p.realisation?.downtime ? minutes(p.realisation.downtime) : "", p.realisation?.ponctualite].filter(Boolean).join(" · ") || "Prévue le " + dfr(p.date_prevue)}</small></div>
            {p.valide_par ? <em className="ms-tag ok">Validée</em> : <em className="ms-tag">Réalisée</em>}
          </div>)}</div>}</Paged> : <p className="ms-empty"><CalendarCheck />Aucune PM réalisée.</p>)}
      </div>}

      {activeTab === "pannes" && <div className="ms-tabBody">
        {openWo.length > 0 && <p className="ms-note crit">{openWo.length} WO ouvert(s) en haut de la liste.</p>}
        {pannes.length ? <Paged rows={[...openWo, ...pannes.filter(p => isClosedPanne(p.statut))]} unit="panne(s)">{pageRows=><div className="ms-rows">{pageRows.map(p => <div key={p.id} className={isClosedPanne(p.statut) ? "" : "open"}>
          <span className="ms-date red"><b>{dfr(p.date_debut).slice(0, 5)}</b><small>{String(p.date_debut || "").slice(0, 4)}</small></span>
          <div>{p.probleme ? <b data-i18n-skip="">{p.probleme}</b> : <b>Panne</b>}<small>{[p.wo, p.technicien, p.downtime ? "arrêt " + minutes(p.downtime) : "", p.pieces_consommees && "pièces : " + p.pieces_consommees].filter(Boolean).join(" · ")}</small></div>
          {isClosedPanne(p.statut) ? <em className="ms-tag ok">Clôturé</em> : <em className="ms-tag crit">Ouvert</em>}
          {p.wo && <button type="button" className="ms-icon" aria-label={"Ouvrir " + p.wo + " dans la liste des pannes"} onClick={() => onNavigate("liste", { query: p.wo, label: "WO " + p.wo })}><ChevronRight /></button>}
        </div>)}</div>}</Paged> : <p className="ms-empty"><Activity />Aucune panne enregistrée pour cette machine.</p>}
      </div>}

      {activeTab === "conso" && <div className="ms-tabBody">{parts.lignes.length ? <Paged rows={parts.lignes}>{pageRows=><div className="ms-rows">{pageRows.map(r => <div key={r.uid}>
        <span className={"ms-src ms-" + String(r.source).toLowerCase()}>{r.source}</span>
        <div><b>{r.nom}</b><small>{r.reference || "Sans référence"} · Qté {r.quantite}{r.wo ? " · " + r.wo : ""}{r.technicien ? " · " + r.technicien : ""}</small></div><em>{dfr(r.date_utilisation)}</em></div>)}</div>}</Paged>
        : <p className="ms-empty"><Boxes />Aucune pièce consommée pour cette machine.</p>}</div>}

      {activeTab === "referentiel" && <div className="ms-tabBody">
        <div className="ms-tabTools"><p>Liste libre des pièces connues pour cette machine (hors stock).</p>
          {canAddRef && <button type="button" className="ms-btn" onClick={() => setModal({ type: "ref", nom: "", reference: "", description: "" })}><Plus /> Ajouter au référentiel</button>}</div>
        {parts.referentiel.length ? <div className="ms-rows">{parts.referentiel.map(r => <div key={r.id}>
          <span className="ms-src ms-ref">Réf.</span><div><b>{r.nom}</b><small>{r.reference || "Sans référence"}{r.description ? " · " + r.description : ""}</small></div>
          <em>{r.utilisations ? r.utilisations + " utilisation(s)" : "Jamais utilisée"}</em></div>)}</div>
          : <p className="ms-empty"><FileText />Aucune pièce dans le référentiel.</p>}
      </div>}
    </section>}

    {modal?.type === "bon" && ctx && <div className="stk"><BonForm api={api} ctx={ctx} pieces={modal.pieces} initial={{ piece_id: modal.piece_id, machine_tag: machine.tag, unite: machine.unite, objet: "Machine " + machine.tag + (machine.designation ? " — " + machine.designation : "") }}
      onClose={() => setModal(null)} onDone={b => { setModal(null); setNotice("Demande " + (b?.numero || "") + " envoyée pour approbation. Suivi dans Stock › Demandes de pièces."); }} /></div>}
    {modal?.type === "link" && <LinkModal pieces={stock.pieces || []} compat={stock.compat} machine={machine.tag} onClose={() => setModal(null)} onPick={linkPiece} />}
    {modal?.type === "ref" && <RefModal machine={machine.tag} onClose={() => setModal(null)} onSave={addRef} />}
    {modal?.type === "report" && <div className="modalBack" role="dialog" aria-modal="true" aria-label="Rapport machine"><div className="modal ms-modal">
      <div className="modalHead"><h3>Rapport machine — {machine.tag}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={() => setModal(null)}><X /></button></div>
      <p className="ms-muted">Fiche, indicateurs, alertes, PM prévues et réalisées, pannes et pièces. Le document s'ouvre dans un nouvel onglet : « Imprimer / PDF » pour l'imprimer ou l'enregistrer en PDF.</p>
      <div className="ms-periods" role="radiogroup" aria-label="Période">{PERIODS.map(([id, l]) => <button key={id} type="button" role="radio" aria-checked={modal.period === id} className={modal.period === id ? "active" : ""} onClick={() => setModal({ ...modal, period: id })}>{l}</button>)}</div>
      <div className="modalActions"><button type="button" onClick={() => setModal(null)}>Annuler</button>
        <button type="button" className="primary" onClick={() => { printMachineReport({ dossier, compat: stock.compat, lignes: parts.lignes, period: modal.period, user }); setModal(null); }}><Printer /> Générer le rapport</button></div>
    </div></div>}
  </div>;
}

function Kpi({ icon: Icon, label, value, sub, tone = "", subTone = "" }) {
  return <div className={"ms-kpi " + tone}><span><Icon />{label}</span><b>{value}</b><small className={subTone}>{sub}</small></div>;
}

function LinkModal({ pieces, compat, machine, onClose, onPick }) {
  const [q, setQ] = useState(""), [qty, setQty] = useState(1), [critique, setCritique] = useState(false);
  const linked = new Set(compat.map(p => p.id));
  const hits = pieces.filter(p => !linked.has(p.id) && matches(q, p.reference, p.designation, p.ref_fabricant, p.fabricant, p.categorie)).slice(0, 30);
  return <div className="modalBack" role="dialog" aria-modal="true" aria-label="Ajouter une pièce compatible"><div className="modal ms-modal">
    <div className="modalHead"><h3>Pièce compatible — {machine}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X /></button></div>
    <div className="ms-search"><Search /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Référence, désignation, fabricant…" aria-label="Chercher une pièce du catalogue" /></div>
    <div className="ms-linkOpts"><label>Quantité par machine<input type="number" min="0.01" step="0.01" inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
      <label className="ms-check"><input type="checkbox" checked={critique} onChange={e => setCritique(e.target.checked)} /> Pièce critique pour cette machine</label></div>
    <div className="ms-pick">{hits.length ? hits.map(p => <button key={p.id} type="button" onClick={() => onPick(p, { quantite_par_machine: Number(qty) || 1, critique })}>
      <span><b>{p.reference}</b> {p.designation}<small>{p.categorie}{p.ref_fabricant ? " · " + p.ref_fabricant : ""}</small></span>
      <em className={p.disponible > 0 ? "pos" : "neg"}>{p.disponible > 0 ? "dispo " + fmt(p.disponible) : "rupture"}</em><Plus /></button>)
      : <p className="ms-empty">{pieces.length ? "Aucune pièce ne correspond." : "Le catalogue du stock est vide : créez d'abord les pièces dans Stock."}</p>}</div>
  </div></div>;
}

function RefModal({ machine, onClose, onSave }) {
  const [form, setForm] = useState({ nom: "", reference: "", description: "" });
  return <div className="modalBack"><form className="modal" onSubmit={e => { e.preventDefault(); onSave(form); }}>
    <div className="modalHead"><h3>Ajouter une pièce — {machine}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X /></button></div>
    <div className="formGrid">
      <label>Nom de la pièce<input required value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></label>
      <label>Référence<input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })} /></label>
      <label className="fullField">Description<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
    </div>
    <div className="modalActions"><button type="button" onClick={onClose}>Annuler</button><button className="primary" type="submit">Ajouter au référentiel</button></div>
  </form></div>;
}
