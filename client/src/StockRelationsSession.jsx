import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from "react";
import {connectStockRelations, StockRelationsSessionExpired} from "./stockRelationsApi.js";

const StockRelationsContext = createContext(null);
const expiredMessage = "La session Gestion Stock Pro a expiré. Reconnecte ton compte.";

export function StockRelationsProvider({children}) {
  const [account, setAccount] = useState(null);
  const [company, setCompany] = useState("");
  const [error, setError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const loginRequest = useRef(null);
  const session = account?.session;

  const disconnect = useCallback((message = "") => {
    setAccount(null);
    setCompany("");
    setError(message);
  }, []);
  const expire = useCallback(() => disconnect(expiredMessage), [disconnect]);

  useEffect(() => () => loginRequest.current?.abort(), []);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(expire, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expire, session]);

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    loginRequest.current?.abort();
    const controller = new AbortController();
    loginRequest.current = controller;
    form.elements.password.value = "";
    setError("");
    setSigningIn(true);
    try {
      const next = await connectStockRelations(String(fields.get("email") || "").trim(), String(fields.get("password") || ""), controller.signal);
      if (controller.signal.aborted) return;
      setAccount(next);
      setCompany(next.companies.length === 1 ? next.companies[0].id : "");
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "Connexion Gestion Stock Pro indisponible.");
    } finally {
      if (loginRequest.current === controller) {
        loginRequest.current = null;
        setSigningIn(false);
      }
    }
  }

  return <StockRelationsContext.Provider value={{account, company, setCompany, error, signingIn, signIn, disconnect, expire}}>
    {children}
  </StockRelationsContext.Provider>;
}

export function useStockRelations() {
  return useContext(StockRelationsContext);
}

export function StockRelationsAccess() {
  const {account, company, setCompany, error, signingIn, signIn, disconnect} = useStockRelations();
  if (!account) return <form className="stock-compatibility-signin" onSubmit={signIn}>
    <p>Connecte ton compte Gestion Stock Pro pour voir les données auxquelles il a accès.</p>
    <label>E-mail Gestion Stock Pro<input name="email" type="email" autoComplete="username" required /></label>
    <label>Mot de passe Gestion Stock Pro<input name="password" type="password" autoComplete="current-password" required /></label>
    {error && <p className="formError" role="alert">{error}</p>}
    <button className="primary" type="submit" disabled={signingIn}>{signingIn ? "Connexion…" : "Connecter Gestion Stock Pro"}</button>
  </form>;

  return <div className="stock-compatibility-actions">
    {account.companies.length > 1 ? <label>Entreprise Gestion Stock Pro
      <select value={company} onChange={event => setCompany(event.target.value)}>
        <option value="">Choisir une entreprise</option>
        {account.companies.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label> : <span>{account.companies[0]?.name || "Aucune entreprise Gestion Stock Pro accessible avec ce compte."}</span>}
    <button type="button" onClick={() => disconnect()}>Déconnecter Gestion Stock Pro</button>
  </div>;
}

export function useStockRelationsData(enabled, load) {
  const {account, company, expire} = useStockRelations();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const session = account?.session;
  useEffect(() => {
    if (!enabled || !company || !session) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const {signal} = controller;
    const finish = update => {
      if (!signal.aborted) setResult({session, company, version, load, ...update});
    };
    load(company, session, signal).then(data => finish({data})).catch(error => {
      if (signal.aborted) return;
      if (error instanceof StockRelationsSessionExpired) expire();
      else finish({error: error.message || "Les données Gestion Stock Pro sont indisponibles."});
    });
    return () => controller.abort();
  }, [enabled, company, session, expire, load, version]);

  const current = enabled && result && result.session === session && result.company === company &&
    result.load === load && result.version === version ? result : null;
  return {company, data: current?.data, error: current?.error, refresh: () => setVersion(value => value + 1)};
}
