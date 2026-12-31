import React, { useEffect, useState } from "react";
import { Database, Play, CircleCheck, AlertTriangle } from "lucide-react";

// Copie Supabase → Neon (administrateurs, environnement de test seulement).
// Visible uniquement quand NEON_DATABASE_URL est définie et que Neon n'est pas encore la base active.
const STEPS = [
  { id: "structure", label: "1. Structure", text: "Crée les tables, index et fonctions dans Neon." },
  { id: "donnees", label: "2. Données", text: "Vide les tables Neon puis y recopie les lignes de Supabase (Supabase est seulement lu)." },
  { id: "finaliser", label: "3. Finaliser", text: "Ajoute les liens entre tables et recale les compteurs d’identifiants." }
];

export function NeonCopyPanel({ api }) {
  const [state, setState] = useState(null), [running, setRunning] = useState(""), [results, setResults] = useState({}), [error, setError] = useState("");
  useEffect(() => { api("/api/admin/neon/etat").then(setState).catch(() => setState(null)); }, []);
  if (!state?.neonConfiguree || state.neonActive || state.production) return null;
  const run = async step => {
    if (step === "donnees" && !window.confirm("Copier toutes les données de Supabase vers Neon ? Les tables Neon seront vidées avant la copie. Supabase n’est pas modifié.")) return;
    setRunning(step); setError("");
    try { const result = await api("/api/admin/neon/copie?etape=" + step, { method: "POST" }); setResults(r => ({ ...r, [step]: result })); }
    catch (e) { setError(e.message || "Étape impossible."); }
    finally { setRunning(""); }
  };
  const summary = result => {
    if (!result) return "";
    if (result.tables) return result.tables.length + " tables copiées · " + result.ecarts + " écart(s)";
    return (result.total ?? 0) + " instructions · " + (result.erreurs?.length ?? 0) + " erreur(s)";
  };
  return <section className="cc-panel">
    <div className="cc-panelHead"><div><h2><Database size={18}/> Copie vers Neon</h2><p>Copie de la base Supabase vers la nouvelle base Neon, à lancer dans l’ordre.</p></div></div>
    {error && <div className="cc-errorBanner"><AlertTriangle size={18}/><span>{error}</span></div>}
    <div className="cc-userTable">{STEPS.map(step => {
      const result = results[step.id], problems = result && ((result.erreurs?.length || 0) + (result.ecarts || 0));
      return <div className="cc-userRow" key={step.id}>
        <span><strong>{step.label}</strong></span>
        <span>{step.text}</span>
        <span>{result ? <>{problems ? <AlertTriangle size={15}/> : <CircleCheck size={15}/>} {summary(result)}</> : "—"}</span>
        <span><button type="button" disabled={Boolean(running)} onClick={() => run(step.id)}><Play size={15}/> {running === step.id ? "En cours…" : "Lancer"}</button></span>
      </div>;
    })}</div>
    {Object.values(results).some(r => r?.tables?.some(t => t.erreur || t.supabase !== t.neon) || r?.erreurs?.length) &&
      <pre className="cc-note" data-i18n-skip>{JSON.stringify(Object.values(results).flatMap(r => [...(r.erreurs || []), ...(r.tables || []).filter(t => t.erreur || t.supabase !== t.neon)]), null, 1).slice(0, 4000)}</pre>}
  </section>;
}
