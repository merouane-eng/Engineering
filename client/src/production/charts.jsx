import React from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Pencil } from "lucide-react";
import { clePas, grouper, motifLabel, pasCourbe } from "./trsModel.js";
import { datePoint, duree, nombre, pct } from "./format.js";

/* Disponibilité × Performance × Qualité = TRS : la formule est l'écran. */
export function Equation({ total, avant, objectif, onObjectif }) {
  const ecart = total.trs !== null && avant?.trs != null ? (total.trs - avant.trs) * 100 : null;
  const atteint = total.trs !== null && total.trs * 100 >= objectif;
  const facteurs = [
    ["Disponibilité", total.disponibilite, "Temps de marche ÷ temps requis", total.subi, "perdues en arrêts"],
    ["Performance", total.performance, "Vitesse réelle ÷ cadence nominale", Math.max(0, total.marche - total.net), "perdues en cadence"],
    ["Qualité", total.qualite, "Quantité bonne ÷ quantité totale", total.net - total.utile, "perdues en rebuts"]
  ];
  return <section className="trs-eq">
    {facteurs.map(([label, value, formule, perte, texte], i) => <React.Fragment key={label}>
      {i > 0 && <span className="trs-op" aria-hidden="true">×</span>}
      <article className="trs-factor"><h2>{label}</h2><strong>{pct(value)}</strong><i aria-hidden="true"><u style={{ width: Math.min(100, (value || 0) * 100) + "%" }} /></i><small>{formule}</small><em><b>{duree(perte)}</b> <span>{texte}</span></em></article>
    </React.Fragment>)}
    <span className="trs-op" aria-hidden="true">=</span>
    <article className={"trs-result" + (atteint ? " ok" : "")}>
      <h2>TRS</h2><strong>{pct(total.trs)}</strong>
      <span className="trs-etat">{total.trs === null ? "Pas de temps requis" : atteint ? "Objectif atteint" : "Sous l’objectif"}</span>
      {onObjectif ? <button type="button" onClick={onObjectif} title="Modifier l’objectif"><span>Objectif</span> <b>{nombre(objectif, 1)} %</b> <Pencil aria-hidden="true" /></button> : <em><span>Objectif</span> <b>{nombre(objectif, 1)} %</b></em>}
      {ecart !== null && <em><b>{ecart >= 0 ? "+" : "−"}{nombre(Math.abs(ecart), 1)} pts</b> <span>par rapport à la période précédente</span></em>}
    </article>
  </section>;
}

/* Cascade des temps : la partie pleine reste, la partie claire est perdue à cette étape. */
export function Cascade({ total }) {
  const net = Math.min(total.net, total.marche), utile = Math.min(total.utile, net);
  const lignes = [
    ["Temps d’ouverture", total.ouverture, 0, ""],
    ["Temps requis", total.requis, total.planifie, "Arrêts planifiés"],
    ["Temps de marche", total.marche, total.subi, "Arrêts non planifiés"],
    ["Temps net", net, total.marche - net, "Perte de cadence"],
    ["Temps utile", utile, net - utile, "Rebuts"]
  ];
  const large = v => (total.ouverture ? v / total.ouverture * 100 : 0) + "%";
  return <ol className="trs-cascade">{lignes.map(([label, reste, perdu, cause]) => <li key={label}>
    <span className="l">{label}</span><b>{duree(reste)}</b>
    <i aria-hidden="true"><u style={{ width: large(reste) }} />{perdu > 0 && <s style={{ width: large(perdu) }} />}</i>
    <small>{cause && <><span>{cause}</span> <b>{perdu > 0 ? "−" + duree(perdu) : duree(0)}</b></>}</small>
  </li>)}</ol>;
}

export function Motifs({ items }) {
  if (!items.length) return <div className="trs-vide">Aucun arrêt non planifié sur cette période.</div>;
  const max = items[0].minutes, somme = items.reduce((s, i) => s + i.minutes, 0);
  return <ol className="trs-motifs">{items.slice(0, 8).map(item => <li key={item.motif}>
    <span className="l">{motifLabel(item.motif)}</span><b>{duree(item.minutes)}</b>
    <i aria-hidden="true"><u style={{ width: item.minutes / max * 100 + "%" }} /></i>
    <small>{Math.round(item.minutes / somme * 100)} % · {item.nombre} <span>arrêt(s)</span></small>
  </li>)}</ol>;
}

function Bulle({ active, payload, pas }) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return <div className="trs-tip"><strong>{pas === "semaine" && <><span>Semaine du</span> </>}{datePoint(p.key, pas)}</strong>
    {[["TRS", p.trs], ["Disponibilité", p.disponibilite], ["Performance", p.performance], ["Qualité", p.qualite]].map(([l, v]) => <div key={l}><span>{l}</span><b>{pct(v)}</b></div>)}</div>;
}

export function Courbe({ rows, plage, objectif }) {
  const pas = pasCourbe(plage.du, plage.au);
  const points = grouper(rows, r => clePas(r.date_jour, pas)).filter(p => p.trs !== null).sort((a, b) => a.key < b.key ? -1 : 1).map(p => ({ ...p, y: p.trs * 100 }));
  const haut = Math.max(100, ...points.map(p => Math.ceil(p.y / 10) * 10));
  return <><p className="trs-legend"><span><i className="line" /><span>{pas === "jour" ? "TRS par jour" : pas === "semaine" ? "TRS par semaine" : "TRS par mois"}</span></span><span><i className="dash" /><span>Objectif</span> {nombre(objectif, 1)} %</span></p>
    <div className="trs-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ top: 8, right: 14, bottom: 0, left: -14 }}>
      <CartesianGrid vertical={false} stroke="var(--apx-chart-grid)" />
      <XAxis dataKey="key" tickFormatter={d => datePoint(d, pas)} tick={{ fill: "var(--apx-muted)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--apx-border)" }} minTickGap={22} />
      <YAxis domain={[0, haut]} tickFormatter={v => v + " %"} tick={{ fill: "var(--apx-muted)", fontSize: 12 }} tickLine={false} axisLine={false} width={62} />
      <Tooltip content={<Bulle pas={pas} />} cursor={{ stroke: "var(--apx-border-strong)" }} />
      <ReferenceLine y={objectif} stroke="var(--apx-muted)" strokeDasharray="5 4" />
      <Line dataKey="y" stroke="var(--apx-chart-1)" strokeWidth={2} dot={points.length <= 45 ? { r: 4, fill: "var(--apx-chart-1)", stroke: "var(--apx-surface)", strokeWidth: 2 } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
    </LineChart></ResponsiveContainer></div></>;
}
