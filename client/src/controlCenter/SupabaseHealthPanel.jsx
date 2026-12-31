import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, CircleCheck, Cpu, Clock3 } from "lucide-react";
import { ALERT_PERCENT, cpuBetween, levelOf } from "./supabaseHealthModel.js";

const QUOTAS = { egress: "Sortie de données", database: "Base de données", storage: "Stockage fichiers" };
const VERDICTS = {
  ok: { pill: "Aucun risque de blocage", title: "Le forfait actuel suffit.", text: "Aucun quota Supabase n’approche de sa limite. Pas d’investissement nécessaire." },
  warn: { pill: "À surveiller", title: "Un quota Supabase se remplit.", text: "Pas d’investissement nécessaire pour le moment, mais la consommation est à suivre." },
  bad: { pill: "Risque de blocage", title: "Un quota Supabase est proche de sa limite ou va la dépasser.", text: "En forfait gratuit, un dépassement prolongé peut bloquer l’application. Les données ne sont pas supprimées." },
  unknown: { pill: "Mesure en cours", title: "Le risque n’est pas encore calculable.", text: "Il faut au moins 24 heures de mesure de la sortie de données pour donner un avis." }
};
export const pillClass = level => level === "ok" ? "ok" : level === "bad" ? "bad" : "warn";

export function Gauge({ label, percent, children }) {
  const level = levelOf(percent), known = percent !== null && percent !== undefined;
  return <div className="cc-gauge">
    <div><strong>{label}</strong><em className={known ? level : ""}>{known ? percent + " %" : "—"}</em></div>
    <span className="cc-bar"><i className={level} style={{ width: known ? Math.min(100, Math.max(percent, 1)) + "%" : 0 }} /></span>
    <small>{children}</small>
  </div>;
}

export function SupabaseHealthPanel({ health, loaded, bytes, stamp }) {
  // Le CPU se calcule entre deux relevés : le premier affichage utilise la charge sur 1 minute.
  const previous = useRef(null), [cpu, setCpu] = useState(null);
  const metrics = health?.metrics || null, egress = health?.egress || null, activity = health?.activity || null;
  useEffect(() => {
    if (!metrics) { setCpu(null); return; }
    const measured = cpuBetween(previous.current, metrics);
    if (measured !== null) setCpu(measured);
    if (!previous.current || measured !== null || metrics.cpu_total_seconds < previous.current.cpu_total_seconds) previous.current = metrics;
  }, [metrics]);

  const risk = health?.risk, plan = health?.plan || {}, verdict = VERDICTS[risk?.level] || VERDICTS.unknown;
  const load = metrics?.load1 !== null && metrics?.load1 !== undefined ? Math.round(metrics.load1 / metrics.cores * 1000) / 10 : null;
  const cpuPercent = !metrics ? null : cpu ?? load;
  const memory = metrics?.memory_total_bytes ? Math.round(metrics.memory_used_bytes / metrics.memory_total_bytes * 1000) / 10 : null;
  const egressMeasured = egress && plan.egress_bytes ? Math.round(egress.bytes_30d / plan.egress_bytes * 1000) / 10 : null;
  const egressProjected = risk?.projected_bytes !== null && risk?.projected_bytes !== undefined && plan.egress_bytes ? Math.round(risk.projected_bytes / plan.egress_bytes * 1000) / 10 : null;
  const number = value => value === null || value === undefined ? "—" : value;

  return <section className="cc-panel">
    <div className="cc-panelHead"><div><h2><Cpu size={18} /> Surveillance Supabase</h2><p>État du processeur et risque de blocage du forfait.</p></div>
      <span className={"cc-statusPill " + pillClass(risk?.level)}>{health ? verdict.pill : loaded ? "Mesure indisponible" : "En attente"}</span></div>
    {!health ? <div className="cc-empty">{loaded ? "Mesure indisponible" : "Chargement…"}</div> : <>
      <div className={"cc-verdict " + pillClass(risk?.level)} role={risk?.level === "bad" ? "alert" : undefined}>
        {risk?.level === "ok" ? <CircleCheck size={19} /> : risk?.level === "bad" || risk?.level === "warn" ? <AlertTriangle size={19} /> : <Clock3 size={19} />}
        <div><strong>{verdict.title}</strong><p>{verdict.text}</p>
          {risk?.worst && risk.level !== "ok" && risk.level !== "unknown" && <p><span>Quota le plus rempli :</span> <b>{QUOTAS[risk.worst]}</b> <b>{risk.percent} %</b></p>}
          {risk?.upgrade && <p><b>Investissement conseillé : passer au forfait Supabase Pro (à partir de 25 $ par mois, 250 Go de sortie inclus).</b></p>}
        </div>
      </div>
      <div className="cc-gauges">
        <Gauge label="Processeur (CPU)" percent={cpuPercent}>{!metrics ? "Mesure indisponible" : cpu === null ? "Charge sur 1 minute" : "Utilisation entre deux relevés"}</Gauge>
        <Gauge label="Mémoire du serveur" percent={memory}>{memory === null ? "Mesure indisponible" : bytes(metrics.memory_used_bytes) + " / " + bytes(metrics.memory_total_bytes)}</Gauge>
        <Gauge label="Sortie de données · 30 jours" percent={egressMeasured}>{egress ? bytes(egress.bytes_30d) + " / " + bytes(plan.egress_bytes) : "Mesure indisponible"}</Gauge>
        <Gauge label="Sortie prévue sur 30 jours" percent={egressProjected}>{egressProjected === null ? "Disponible après 24 h de mesure" : bytes(risk.projected_bytes) + " / " + bytes(plan.egress_bytes)}</Gauge>
      </div>
      <div className="cc-capStats">
        <span><small>Requêtes actives</small><strong>{number(activity?.active)}</strong></span>
        <span><small>Requête la plus longue</small><strong>{activity ? activity.longest_seconds + " s" : "—"}</strong></span>
        <span><small>Requêtes bloquées</small><strong>{number(activity?.waiting_locks)}</strong></span>
        <span><small>Charge 1 / 5 / 15 min</small><strong>{metrics ? [metrics.load1, metrics.load5, metrics.load15].map(number).join(" / ") : "—"}</strong></span>
        <span><small>Sortie aujourd’hui</small><strong>{egress ? bytes(egress.bytes_today) : "—"}</strong></span>
        <span><small>Mesure depuis</small><strong>{egress?.since ? stamp(egress.since) : "—"}</strong></span>
      </div>
      <p className="cc-note"><span>Alerte à partir de</span> <span>{ALERT_PERCENT} %</span><span>. La sortie est mesurée par le serveur de l’application, sans les documents téléchargés directement. Le chiffre officiel est dans Usage, sur le tableau de bord Supabase.</span></p>
    </>}
  </section>;
}
