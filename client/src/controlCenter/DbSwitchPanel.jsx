import React, { useEffect, useState } from "react";
import { Database, RefreshCw, ArrowRightLeft, CircleCheck, AlertTriangle, Undo2 } from "lucide-react";

// Bascule d'urgence Supabase ↔ Neon (administrateurs). Neon garde une copie de secours, refaite
// chaque nuit et à la demande ; un clic fait travailler toute l'équipe sur l'autre base.
const fmt = value => value ? new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "jamais";
const bytes = n => { n = Number(n) || 0; return n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + " Go" : n >= 1024 ** 2 ? (n / 1024 ** 2).toFixed(1) + " Mo" : Math.round(n / 1024) + " Ko"; };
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
      if (key === "copie") setInfo(result.ok ? `Copie terminée : ${result.copiees != null && !result.complete ? result.copiees + "/" + result.tables + " tables modifiées recopiées" : "copie complète"}, ${result.lignes} lignes${result.fichiers ? `, ${result.fichiers.fichiers} fichiers (${result.fichiers.copies} nouveaux)` : ""}, en ${result.duree_s} s.` : `Copie terminée avec ${result.ecarts?.length || 0} écart(s) et ${result.erreurs?.length || 0} erreur(s).`);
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
  const report = state.copie_rapport || {}, neon = state.neon || {}, files = report.fichiers;
  const used = neon.taille && neon.quota ? Math.round(neon.taille / neon.quota * 100) : null;
  const level = used == null ? "" : used >= 80 ? "bad" : used >= 60 ? "warn" : "ok";
  return <section className="cc-panel">
    <div className="cc-panelHead"><div>
      <h2><Database size={18}/> Base de données : bascule d’urgence</h2>
      <p>Neon garde une copie de secours complète de Supabase (données et fichiers joints), refaite chaque nuit. En cas de blocage de Supabase, un clic fait travailler toute l’équipe sur Neon.</p>
    </div><span className={"dbs-badge " + (onNeon ? "warn" : "ok")}>{onNeon ? "Urgence : Neon actif" : "Normal : Supabase actif"}</span></div>
    {error && <div className="cc-errorBanner"><AlertTriangle size={18}/><span>{error}</span></div>}
    {info && <div className="cc-note"><CircleCheck size={15}/> {info}</div>}
    <div className="cc-capStats">
      <span><small>Base active</small><strong>{baseName(state.base)}{state.statut === "transfert" ? " · changement…" : ""}</strong></span>
      <span><small>Depuis</small><strong>{state.change_le ? fmt(state.change_le) : "toujours"}</strong></span>
      <span><small>Dernière copie</small><strong>{fmt(state.derniere_copie)}{state.copie_ok === false ? " ⚠" : ""}</strong></span>
      <span><small>Dernière copie : données</small><strong>{report.lignes != null ? (report.copiees != null && !report.complete ? `${report.copiees}/${report.tables} tables modifiées · ${report.lignes.toLocaleString("fr-FR")} lignes` : `complète · ${report.lignes.toLocaleString("fr-FR")} lignes`) : report.erreur ? "échec" : "—"}</strong></span>
      <span><small>Fichiers joints dans Neon</small><strong>{neon.fichiers != null ? `${neon.fichiers} · ${bytes(neon.fichiers_taille)}` : "—"}</strong></span>
      <span><small>Prochaine copie auto</small><strong>{state.production ? "cette nuit, 3 h" : "production seulement"}</strong></span>
    </div>
    <h3 className="dbs-sub">État de Neon</h3>
    <div className="cc-gauges">
      <div className="cc-gauge"><div><strong>Stockage utilisé</strong><em className={level}>{used == null ? "—" : used + " %"}</em></div>
        <span className="cc-bar"><i className={level} style={{ width: used == null ? 0 : Math.min(100, Math.max(used, 1)) + "%" }}/></span>
        <small>{neon.taille ? `${bytes(neon.taille)} sur ${bytes(neon.quota)} (forfait gratuit)` : "—"}</small></div>
      <div className="cc-gauge"><div><strong>Réponse</strong><em className={neon.latence_ms > 3000 ? "warn" : "ok"}>{neon.latence_ms != null ? neon.latence_ms + " ms" : "—"}</em></div>
        <small>{neon.latence_ms > 1500 ? "Neon se réveillait (il s’endort après 5 min sans requête)." : "Neon répond."}</small></div>
      <div className="cc-gauge"><div><strong>Tables</strong><em>{neon.tables ?? "—"}</em></div><small>{neon.connexions != null ? neon.connexions + " connexion(s) ouvertes" : ""}</small></div>
      <div className="cc-gauge"><div><strong>Version</strong><em>{neon.version ? "PG " + String(neon.version).split(" ")[0] : "—"}</em></div>
        <small>{neon.fichiers_a_renvoyer ? neon.fichiers_a_renvoyer + " fichier(s) déposé(s) pendant l’urgence, à renvoyer" : "Région Francfort"}</small></div>
    </div>
    {files?.erreur && <div className="cc-errorBanner"><AlertTriangle size={18}/><span>Fichiers joints non copiés : {files.erreur}</span></div>}
    <div className="dbs-actions">
      <button type="button" className="dbs-action" disabled={locked || onNeon} onClick={() => run("copie", "/api/admin/base/copie", null,
        "Recopier maintenant Supabase dans Neon (données et fichiers joints) ? La copie de secours précédente sera remplacée. Supabase est seulement lu.")}>
        <span className="dbs-icon"><RefreshCw size={20} className={busy === "copie" ? "cc-spin" : ""}/></span>
        <span><strong>{busy === "copie" ? "Copie en cours…" : "Copier maintenant"}</strong><small>Met à jour la copie de secours dans Neon (environ 20 s).</small></span>
      </button>
      {onNeon
        ? <button type="button" className="dbs-action primary" disabled={locked} onClick={() => run("supabase", "/api/admin/base/basculer", { vers: "supabase" },
            "Revenir sur Supabase ? Les saisies et fichiers déposés dans Neon seront recopiés dans Supabase. Les enregistrements sont bloqués environ une minute.")}>
            <span className="dbs-icon"><Undo2 size={20}/></span>
            <span><strong>{busy === "supabase" ? "Retour en cours…" : "Revenir sur Supabase"}</strong><small>Recopie d’abord dans Supabase ce qui a été saisi dans Neon.</small></span>
          </button>
        : <button type="button" className="dbs-action danger" disabled={locked} onClick={() => run("neon", "/api/admin/base/basculer", { vers: "neon" },
            "Passer toute l’équipe sur Neon ? Une dernière copie depuis Supabase est faite d’abord. Les enregistrements sont bloqués environ une minute.")}>
            <span className="dbs-icon"><ArrowRightLeft size={20}/></span>
            <span><strong>{busy === "neon" ? "Bascule en cours…" : "Passer sur Neon"}</strong><small>Urgence : toute l’équipe travaille sur la copie Neon.</small></span>
          </button>}
      {canForce && !onNeon && <button type="button" className="dbs-action danger" disabled={locked} onClick={() => run("neon", "/api/admin/base/basculer", { vers: "neon", sansCopie: true },
        `Basculer sur Neon sans dernière copie ? Neon contient les données de la copie du ${fmt(state.derniere_copie)} : les saisies faites depuis dans Supabase n’y seront pas.`)}>
        <span className="dbs-icon"><ArrowRightLeft size={20}/></span>
        <span><strong>Basculer sans dernière copie</strong><small>Supabase ne répond pas : Neon garde la copie du {fmt(state.derniere_copie)}.</small></span>
      </button>}
    </div>
    {onNeon && <p className="dbs-hint">Pendant l’urgence, un nouveau fichier joint est limité à 4 Mo. Les suppressions faites dans Neon ne sont pas reportées dans Supabase au retour.</p>}
    {!state.production && <p className="dbs-hint">Environnement de test : le retour sur Supabase ne fait qu’une simulation (Supabase est partagé avec la production).</p>}
    {state.journal?.length > 0 && <ul className="cc-note" data-i18n-skip>{state.journal.map((j, i) => <li key={i}>
      {fmt(j.le)} · {j.action === "copie" ? `copie ${j.ok ? "réussie" : "échouée"}${j.lignes ? " (" + j.lignes + " lignes)" : ""}` : j.action === "bascule" ? `bascule vers ${baseName(j.vers)}${j.sansCopie ? " sans copie" : ""}${j.simulation ? " (simulation du retour)" : ""}` : `retour ${j.ok ? "réussi" : "échoué"}`} · {j.par}
    </li>)}</ul>}
  </section>;
}
