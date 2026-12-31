import React, { useEffect, useState } from "react";
import { Database, RefreshCw, ArrowRightLeft, CircleCheck, AlertTriangle, Undo2 } from "lucide-react";

// Bascule d'urgence Supabase ↔ Neon (administrateurs). Neon garde une copie de secours, refaite
// chaque nuit et à la demande ; un clic fait travailler toute l'équipe sur l'autre base.
const fmt = value => value ? new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "jamais";
const baseName = base => base === "neon" ? "Neon" : "Supabase";

export function DbSwitchPanel({ api }) {
  const [state, setState] = useState(null), [busy, setBusy] = useState(""), [error, setError] = useState(""), [info, setInfo] = useState(""), [canForce, setCanForce] = useState(false);
  const load = () => api("/api/admin/base/etat").then(setState).catch(() => setState(null));
  useEffect(() => { load(); }, []);
  if (!state?.neonConfiguree) return null;
  const run = async (key, path, body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key); setError(""); setInfo(""); setCanForce(false);
    try {
      const result = await api(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      if (key === "copie") setInfo(result.ok ? `Copie terminée : ${result.lignes} lignes, ${result.tables} tables, en ${result.duree_s} s.` : `Copie terminée avec ${result.ecarts?.length || 0} écart(s) et ${result.erreurs?.length || 0} erreur(s).`);
      else if (result.base === "neon") setInfo("L’équipe travaille maintenant sur Neon." + (result.avertissement ? " " + result.avertissement : ""));
      else setInfo(result.retour?.simulation
        ? `Retour sur Supabase. Environnement de test : ${result.retour.lignes} lignes de Neon comptées, rien n’a été écrit dans Supabase (partagé avec la production).`
        : `Retour sur Supabase : ${result.retour?.lignes || 0} lignes de Neon recopiées dans Supabase.`);
    } catch (e) {
      setError(e.message || "Opération impossible.");
      if (key === "neon") setCanForce(true);
    } finally { setBusy(""); load(); }
  };
  const onNeon = state.base === "neon", locked = state.force || Boolean(busy) || state.enCours;
  const report = state.copie_rapport || {};
  return <section className="cc-panel">
    <div className="cc-panelHead"><div>
      <h2><Database size={18}/> Base de données : bascule d’urgence</h2>
      <p>Neon garde une copie de secours de Supabase, refaite chaque nuit. En cas de blocage de Supabase, un clic fait travailler toute l’équipe sur Neon.</p>
    </div></div>
    {error && <div className="cc-errorBanner"><AlertTriangle size={18}/><span>{error}</span></div>}
    {info && <div className="cc-note"><CircleCheck size={15}/> {info}</div>}
    <div className="cc-userTable">
      <div className="cc-userRow">
        <span><strong>Base active</strong></span>
        <span><strong>{baseName(state.base)}</strong>{state.force ? " (imposée par le réglage du déploiement)" : ""}{state.statut === "transfert" ? " · changement en cours" : ""}</span>
        <span>{state.change_le ? `depuis le ${fmt(state.change_le)}${state.change_par ? " · " + state.change_par : ""}` : ""}</span>
        <span/>
      </div>
      <div className="cc-userRow">
        <span><strong>Copie de secours</strong></span>
        <span>{state.copie_ok === false ? <AlertTriangle size={15}/> : state.copie_ok ? <CircleCheck size={15}/> : null} Dernière copie : {fmt(state.derniere_copie)}{state.copie_par ? " · " + state.copie_par : ""}</span>
        <span>{report.erreur ? report.erreur : report.lignes != null ? `${report.lignes} lignes · ${report.tables} tables${report.ecarts?.length ? " · " + report.ecarts.length + " écart(s)" : ""}` : ""}</span>
        <span><button type="button" disabled={locked || onNeon} onClick={() => run("copie", "/api/admin/base/copie", null,
          "Recopier maintenant toutes les données de Supabase dans Neon ? La copie de secours précédente sera remplacée. Supabase est seulement lu.")}>
          <RefreshCw size={15}/> {busy === "copie" ? "Copie…" : "Copier maintenant"}</button></span>
      </div>
      <div className="cc-userRow">
        <span><strong>Basculer</strong></span>
        <span>{onNeon
          ? "Revenir sur Supabase : les saisies faites dans Neon sont d’abord recopiées dans Supabase. Les suppressions faites dans Neon ne sont pas reportées."
          : "Passer sur Neon : dernière copie depuis Supabase si possible, puis toute l’équipe travaille sur Neon. Les fichiers joints restent sur Supabase."}</span>
        <span>{state.production ? "" : "Environnement de test : le retour ne fait qu’une simulation (Supabase est partagé avec la production)."}</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "stretch" }}>{onNeon
          ? <button type="button" disabled={locked} onClick={() => run("supabase", "/api/admin/base/basculer", { vers: "supabase" },
              "Revenir sur Supabase ? Les saisies faites dans Neon seront recopiées dans Supabase. Les enregistrements sont bloqués environ une minute.")}>
              <Undo2 size={15}/> {busy === "supabase" ? "Retour…" : "Revenir sur Supabase"}</button>
          : <button type="button" disabled={locked} onClick={() => run("neon", "/api/admin/base/basculer", { vers: "neon" },
              "Passer toute l’équipe sur Neon ? Une dernière copie depuis Supabase est faite d’abord. Les enregistrements sont bloqués environ une minute.")}>
              <ArrowRightLeft size={15}/> {busy === "neon" ? "Bascule…" : "Passer sur Neon"}</button>}
          {canForce && !onNeon && <button type="button" disabled={locked} onClick={() => run("neon", "/api/admin/base/basculer", { vers: "neon", sansCopie: true },
            `Basculer sur Neon sans dernière copie ? Neon contient les données de la copie du ${fmt(state.derniere_copie)} : les saisies faites depuis dans Supabase n’y seront pas.`)}>
            <ArrowRightLeft size={15}/> Basculer sans dernière copie</button>}
        </span>
      </div>
    </div>
    {state.journal?.length > 0 && <ul className="cc-note" data-i18n-skip>{state.journal.map((j, i) => <li key={i}>
      {fmt(j.le)} · {j.action === "copie" ? `copie ${j.ok ? "réussie" : "échouée"}${j.lignes ? " (" + j.lignes + " lignes)" : ""}` : j.action === "bascule" ? `bascule vers ${baseName(j.vers)}${j.sansCopie ? " sans copie" : ""}${j.simulation ? " (simulation du retour)" : ""}` : `retour ${j.ok ? "réussi" : "échoué"}`} · {j.par}
    </li>)}</ul>}
  </section>;
}
