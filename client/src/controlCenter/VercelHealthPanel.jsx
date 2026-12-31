import React from "react";
import { AlertTriangle, CircleCheck, Clock3, Triangle } from "lucide-react";
import { ALERT_PERCENT } from "./supabaseHealthModel.js";
import { Gauge, pillClass } from "./SupabaseHealthPanel.jsx";

const VERDICTS = {
  ok: { pill: "Aucun risque de blocage", title: "Au rythme actuel, le forfait Vercel suffit.", text: "Aucun quota mesuré n’approche de sa limite." },
  warn: { pill: "À surveiller", title: "Un quota Vercel se remplit.", text: "Au rythme actuel, la consommation est à suivre." },
  bad: { pill: "Risque de blocage", title: "Un quota Vercel est proche de sa limite ou va la dépasser.", text: "En forfait gratuit, un dépassement met le site en pause. Les données ne sont pas supprimées." },
  unknown: { pill: "Mesure en cours", title: "Le rythme n’est pas encore calculable.", text: "Il faut au moins 24 heures de mesure pour donner un avis." }
};
const NAMES = { cpu_ms: "CPU actif", appels: "Appels de fonctions", memoire_mo_ms: "Mémoire réservée", octets: "Transfert serveur" };

export function VercelHealthPanel({ vercel, loaded, bytes, stamp, language }) {
  const usage = vercel?.usage || null, plan = vercel?.plan || {}, official = vercel?.official || null, live = official?.functions || null;
  const verdict = VERDICTS[usage?.level] || VERDICTS.unknown, level = usage?.level || "unknown";
  const count = value => value === null || value === undefined ? "—" : Number(value).toLocaleString(language);
  const time = ms => {
    if (ms === null || ms === undefined) return "—";
    const s = ms / 1000;
    return s < 60 ? s.toLocaleString(language, { maximumFractionDigits: 1 }) + " s" : s < 3600 ? Math.floor(s / 60) + " min " + Math.round(s % 60) + " s" : Math.floor(s / 3600) + " h " + Math.floor(s % 3600 / 60) + " min";
  };
  const memory = value => (value / 1024 / 3600e3).toLocaleString(language, { maximumFractionDigits: 2 }) + " GB-h";
  const format = { cpu_ms: time, appels: count, memoire_mo_ms: memory, octets: bytes };
  const quota = id => usage?.quotas.find(q => q.id === id), cpu = quota("cpu_ms"), calls = quota("appels");

  return <section className="cc-panel">
    <div className="cc-panelHead"><div><h2><Triangle size={18} /> Surveillance Vercel</h2><p>Processeur et quotas du forfait gratuit, sur 30 jours glissants.</p></div>
      <span className={"cc-statusPill " + pillClass(usage?.level)}>{usage ? verdict.pill : loaded ? "Mesure indisponible" : "En attente"}</span></div>
    {!usage ? <div className="cc-empty">{loaded ? "Mesure indisponible" : "Chargement…"}</div> : <>
      <div className={"cc-verdict " + pillClass(level)} role={level === "bad" ? "alert" : undefined}>
        {level === "ok" ? <CircleCheck size={19} /> : level === "unknown" ? <Clock3 size={19} /> : <AlertTriangle size={19} />}
        <div><strong>{verdict.title}</strong><p>{verdict.text}</p>
          {(level === "bad" || level === "warn") && <p><span>Quota le plus rempli :</span> <b>{NAMES[usage.worst]}</b> <b>{usage.percent} %</b></p>}
        </div>
      </div>
      <div className="cc-gauges">{usage.quotas.map(q => <Gauge key={q.id} label={NAMES[q.id]} percent={q.projected_percent ?? q.percent}>
        <span>{format[q.id](q.used)} / {format[q.id](plan[q.id])}</span><br />
        {q.projected === null ? <span>Prévision après 24 h de mesure</span> : <><span>Prévu sur 30 jours :</span> <span>{format[q.id](q.projected)}</span></>}
      </Gauge>)}</div>
      <div className="cc-capStats">
        <span><small>CPU aujourd’hui</small><strong>{time(cpu.today)}</strong></span>
        <span><small>CPU maximum par jour</small><strong>{time(plan.cpu_ms / 30)}</strong></span>
        <span><small>Appels aujourd’hui</small><strong>{count(calls.today)}</strong></span>
        <span><small>CPU par appel</small><strong>{calls.today ? Math.round(cpu.today / calls.today) + " ms" : "—"}</strong></span>
        <span><small>Version en ligne</small><strong data-i18n-skip="">{vercel.version || "—"}</strong></span>
        <span><small>Mesure depuis</small><strong>{stamp(usage.since)}</strong></span>
      </div>
      {official?.configured && <>
        <p className="cc-note cc-noteHead">Chiffres officiels Vercel des 30 dernières minutes</p>
        <div className="cc-capStats">
          <span><small>CPU actif</small><strong>{time(live?.cpu_ms)}</strong></span>
          <span><small>Appels de fonctions</small><strong>{count(live?.appels)}</strong></span>
          <span><small>Erreurs serveur</small><strong>{count(live?.erreurs)}</strong></span>
          <span><small>Mémoire maximale</small><strong>{live?.memoire_mo ? bytes(live.memoire_mo * 1024 ** 2) : "—"}</strong></span>
          <span><small>Transfert serveur</small><strong>{live ? bytes(live.octets) : "—"}</strong></span>
          <span><small>Déploiements sur 24 h</small><strong>{count(official.deployments_24h)} / {plan.deployments_day}</strong></span>
        </div>
      </>}
      <p className="cc-note"><span>Alerte à partir de</span> <span>{ALERT_PERCENT} %</span><span>. Mesure faite par le serveur de l’application : la consommation d’avant le début de la mesure n’est pas comptée. Le total officiel est dans Usage, sur le tableau de bord Vercel.</span></p>
      {official && !official.configured && <p className="cc-note">Chiffres officiels en direct et nombre de déploiements : jeton Vercel non configuré.</p>}
    </>}
  </section>;
}
