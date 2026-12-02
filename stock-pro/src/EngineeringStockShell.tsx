import {useEffect, useState} from "react";
import {ArrowLeft} from "lucide-react";
import StockPage from "../../client/src/StockPage.jsx";
import {permittedModule} from "../../client/src/accessPolicy.js";
import StockAIAssistant from "./StockAIAssistant";

type User = {id: string; role: string; nom?: string; prenom?: string; username?: string; permissions?: Record<string, unknown>};

async function engineeringRequest(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("engineering_token");
  if (!token) throw new Error("Connecte-toi à Engineering pour ouvrir le magasin.");
  const response = await fetch(path, {...options, cache: "no-store", headers: {
    "Content-Type": "application/json", Authorization: "Bearer " + token
  }});
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) throw new Error("Ta session Engineering a expiré. Reconnecte-toi pour continuer.");
  if (!response.ok) throw new Error(result.error || "Le magasin Engineering est temporairement indisponible.");
  return result;
}

function askAssistant(text: string, lang: string) {
  return engineeringRequest("/api/stock-test/workspace/assistant", {
    method: "POST", body: JSON.stringify({question: text, language: lang})
  });
}

export default function EngineeringStockShell() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const lang = localStorage.getItem("engineering_language") === "en" ? "en" : "fr";

  useEffect(() => {
    const controller = new AbortController();
    engineeringRequest("/api/me", {signal: controller.signal})
      .then(account => {
        if (controller.signal.aborted) return;
        if (!account.id || !permittedModule(account, "stock")) throw new Error("Ton compte n’a pas accès au magasin.");
        if (account.must_change_password) throw new Error("Ouvre Engineering pour définir ton nouveau mot de passe.");
        setUser(account);
      })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <div className="stock-pro-host">
    <header className="topbar">
      <div className="stock-pro-host-brand"><img src={import.meta.env.BASE_URL + "brand-mark.svg"} alt="" /><strong>Gestion Stock Pro</strong></div>
      <a className="secondary-btn" href="/?module=stock"><ArrowLeft size={16} /> Engineering</a>
      {user && <span>{[user.prenom, user.nom].filter(Boolean).join(" ") || user.username}</span>}
    </header>
    <main className="page-content">
      {loading && <p role="status">Vérification de la session Engineering…</p>}
      {error && <section className="panel"><p role="alert">{error}</p><a href="/?module=stock">Ouvrir Engineering</a></section>}
      {user && <StockPage user={user} api={engineeringRequest} language={lang} initialEquipmentId=""
        onClearEquipmentLink={()=>{}} onOpenEngineeringSettings={()=>location.assign("/?module=parametres")} originalShell />}
    </main>
    {user && <StockAIAssistant companyName="Engineering" companyId="engineering-test" lang={lang} page="stock"
      role={user.role} userId={user.id} accessKey={JSON.stringify(user.permissions || {})}
      requestAnswer={text => askAssistant(text, lang)} />}
  </div>;
}
