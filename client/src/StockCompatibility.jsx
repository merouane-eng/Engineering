import React, { useEffect, useId, useRef, useState } from "react";
import { Link2, X } from "lucide-react";
import { joinCompatibleParts, matchStockEquipment } from "./stockRelations.js";
import { connectStockRelations, readStockCompatibility, readStockEquipment, StockRelationsSessionExpired } from "./stockRelationsApi.js";
import { useLanguage } from "./i18n.jsx";
import "./stockCompatibility.css";

const expiredMessage = "La session Gestion Stock Pro a expiré. Reconnecte ton compte.";

export default function StockCompatibility({machine, api, onClose}) {
  const {language} = useLanguage();
  const quantityFormat = new Intl.NumberFormat(language === "en" ? "en-GB" : "fr-FR", {maximumFractionDigits: 3});
  const title = useId();
  const dialog = useRef(null);
  const signInRequest = useRef(null);
  const [account, setAccount] = useState(null);
  const [company, setCompany] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [request, setRequest] = useState(null);
  const [version, setVersion] = useState(0);
  const isOpen = Boolean(machine);
  const machineId = machine?.id;
  const tag = machine?.tag;
  const session = account?.session;
  const requested = request && request.machineId === machineId && request.company === company && request.version === version ? request : null;

  useEffect(() => {
    const element = dialog.current;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
    if (!isOpen) {
      signInRequest.current?.abort();
      setRequest(null);
    }
  }, [isOpen]);

  useEffect(() => () => signInRequest.current?.abort(), []);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      setAccount(null);
      setCompany("");
      setRequest(null);
      setAuthError(expiredMessage);
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [session]);

  useEffect(() => {
    if (!machineId || !company || !session) return;
    const controller = new AbortController();
    const signal = controller.signal;
    const finish = value => {
      if (!signal.aborted) setRequest({machineId, company, version, ...value});
    };
    async function load() {
      try {
        const local = await api("/api/machines/" + encodeURIComponent(machineId) + "/stock-compatibility", {signal});
        if (!local.matchable) return finish({status: "ambiguous"});
        const candidates = await readStockEquipment(company, session, signal);
        const match = matchStockEquipment(tag, candidates);
        if (match.status !== "matched") return finish(match);
        const {compatibilities, products} = await readStockCompatibility(company, match.equipment.id, session, signal);
        finish({...match, parts: joinCompatibleParts(compatibilities, products, local.parts)});
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof StockRelationsSessionExpired) {
          setAccount(null);
          setCompany("");
          setRequest(null);
          setAuthError(expiredMessage);
        } else {
          finish({status: "error", message: error.message || "Le rapprochement est temporairement indisponible."});
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [api, machineId, tag, session, company, version]);

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const controller = new AbortController();
    signInRequest.current?.abort();
    signInRequest.current = controller;
    setAuthError("");
    setSigningIn(true);
    form.elements.password.value = "";
    try {
      const next = await connectStockRelations(String(fields.get("email") || "").trim(), String(fields.get("password") || ""), controller.signal);
      if (!controller.signal.aborted) {
        setAccount(next);
        setCompany(next.companies.length === 1 ? next.companies[0].id : "");
      }
    } catch (error) {
      if (!controller.signal.aborted) setAuthError(error.message || "Connexion Gestion Stock Pro indisponible.");
    } finally {
      if (signInRequest.current === controller) {
        setSigningIn(false);
        signInRequest.current = null;
      }
    }
  }

  function disconnect() {
    setAccount(null);
    setCompany("");
    setRequest(null);
    setAuthError("");
  }

  return <dialog className="stock-compatibility" ref={dialog} aria-labelledby={title} onClose={onClose}>
    {machine && <>
      <header className="stock-compatibility-heading">
        <div><h2 id={title}><Link2 size={19} aria-hidden="true"/> Compatibilités pièces</h2>
          <p>{[tag, machine.designation].filter(Boolean).join(" · ")}</p></div>
        <button type="button" aria-label="Fermer" onClick={() => dialog.current.close()}><X size={19}/></button>
      </header>
      {!account ? <form className="stock-compatibility-signin" onSubmit={signIn}>
        <p>Connecte un compte Gestion Stock Pro pour consulter les pièces autorisées pour cette machine.</p>
        <label>E-mail Gestion Stock Pro<input name="email" type="email" autoComplete="username" required /></label>
        <label>Mot de passe Gestion Stock Pro<input name="password" type="password" autoComplete="current-password" required /></label>
        {authError && <p className="formError" role="alert">{authError}</p>}
        <button className="primary" type="submit" disabled={signingIn}>{signingIn ? "Connexion…" : "Connecter Gestion Stock Pro"}</button>
      </form> : <>
        <div className="stock-compatibility-actions">
          {account.companies.length > 1 ? <label>Entreprise Gestion Stock Pro
            <select value={company} onChange={event => setCompany(event.target.value)}>
              <option value="">Choisir une entreprise</option>
              {account.companies.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label> : <span>{account.companies[0]?.name}</span>}
          <button type="button" onClick={disconnect}>Déconnecter Gestion Stock Pro</button>
        </div>
        {!account.companies.length && <p role="status">Aucune entreprise Gestion Stock Pro accessible avec ce compte.</p>}
        {company && <div className="stock-compatibility-results">
          {!requested && <p role="status">Recherche des pièces compatibles…</p>}
          {requested?.status === "error" && <div>
            <p className="formError" role="alert">{requested.message}</p>
            <button type="button" onClick={() => setVersion(value => value + 1)}>Réessayer</button>
          </div>}
          {requested?.status === "missing" && <p role="status">Aucun équipement accessible avec ce tag dans cette entreprise.</p>}
          {requested?.status === "ambiguous" && <p role="status">Le tag correspond à plusieurs équipements. Vérifie le tag avant de relier les pièces.</p>}
          {requested?.status === "matched" && <>
            <div className="stock-compatibility-match">
              <strong>Équipement lié · {requested.equipment.equipment_tag}</strong>
              <span>{requested.equipment.name}</span>
              <button type="button" onClick={() => setVersion(value => value + 1)}>Actualiser</button>
            </div>
            {requested.parts.length ? <div className="stock-compatibility-table">
              <table>
                <caption>Pièces compatibles déclarées dans Gestion Stock Pro</caption>
                <thead><tr><th scope="col">Pièce</th><th scope="col">Référence</th><th scope="col">Qté par équipement</th><th scope="col">Référentiel Engineering</th></tr></thead>
                <tbody>{requested.parts.map(part => <tr key={part.id}>
                  <td><strong>{part.name}</strong>{part.critical && <span className="stock-compatibility-critical">Critique</span>}{part.inactive && <small>Article inactif</small>}</td>
                  <td>{part.reference || "—"}{part.oemReference && <small>OEM {part.oemReference}</small>}</td>
                  <td>{part.quantity == null ? "—" : quantityFormat.format(part.quantity)}{part.unit && <small>{part.unit}</small>}</td>
                  <td>{part.engineeringLink ? part.engineeringLink.name || "Pièce liée" :
                    part.ambiguous ? "Référence ambiguë" : "Aucun lien référencé"}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p role="status">Aucune pièce compatible accessible pour cet équipement.</p>}
          </>}
        </div>}
      </>}
    </>}
  </dialog>;
}
