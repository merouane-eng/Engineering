import React, {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import {connectStockRelations,StockRelationsSessionExpired,stockRelationsEnabled} from "./stockRelationsApi.js";
const StockRelationsContext=createContext(null);
const expiredMessage="La session Gestion Stock Pro a expiré. Reconnecte-toi à Engineering.";
export function StockRelationsProvider({children,user}){
 const [account,setAccount]=useState(null),[company,setCompany]=useState(""),[error,setError]=useState(""),[signingIn,setSigningIn]=useState(false),[attempt,setAttempt]=useState(0);
 const loginRequest=useRef(null),session=account?.session;
 const disconnect=useCallback((message="")=>{setAccount(null);setCompany("");setError(message);},[]);
 const expire=useCallback(()=>disconnect(expiredMessage),[disconnect]);
 const reconnect=useCallback(()=>setAttempt(x=>x+1),[]);
 useEffect(()=>()=>loginRequest.current?.abort(),[]);
 useEffect(()=>{
  loginRequest.current?.abort();
  if(!user?.id){
   setAccount(null);setCompany("");setError("");setSigningIn(false);
   return;
  }
  if(!stockRelationsEnabled||(user.role!=="admin"&&!user.permissions?.stockParts?.view&&!user.permissions?.stockRequests?.view)){
   setAccount(null);setCompany("");setSigningIn(false);
   return;
  }
  const controller=new AbortController();loginRequest.current=controller;
  // Never keep a previous user's Stock Pro session while a new SSO exchange runs.
  setAccount(null);setCompany("");setSigningIn(true);setError("");
  connectStockRelations(controller.signal).then(next=>{if(!controller.signal.aborted){setAccount(next);setCompany(next.companies[0]?.id||"");}})
   .catch(e=>{if(!controller.signal.aborted){setAccount(null);setCompany("");setError(e.message||"Connexion Gestion Stock Pro indisponible.");}})
   .finally(()=>{if(loginRequest.current===controller){loginRequest.current=null;setSigningIn(false);}});
  return()=>controller.abort();
 },[user?.id,user?.role,user?.permissions?.stockParts?.view,user?.permissions?.stockRequests?.view,attempt]);
 useEffect(()=>{if(!session)return;const timer=setTimeout(expire,Math.max(0,session.expiresAt-Date.now()));return()=>clearTimeout(timer);},[expire,session]);
 return <StockRelationsContext.Provider value={{account,company,setCompany,error,signingIn,reconnect,disconnect,expire}}>{children}</StockRelationsContext.Provider>;
}
export function useStockRelations(){return useContext(StockRelationsContext);}
export function StockRelationsAccess(){
 const {account,error,signingIn,reconnect}=useStockRelations();
 if(!account)return <div className="stock-compatibility-signin"><p>Connexion unique Engineering → Gestion Stock Pro</p><p>{signingIn?"Ouverture de votre espace SOPHAL…":error||"L’accès au stock est vérifié selon vos droits et vos affectations Engineering."}</p>{error&&<button type="button" onClick={reconnect}>Réessayer</button>}</div>;
 return <div className="stock-compatibility-actions"><span>Connecté via Engineering · SOPHAL</span><span>{account.warehouseIds.length} magasin(s) autorisé(s)</span><button type="button" onClick={reconnect}>Reconnecter le stock</button></div>;
}
export function useStockRelationsData(enabled,load){
 const {account,company,expire}=useStockRelations();const [version,setVersion]=useState(0),[result,setResult]=useState(null),session=account?.session;
 useEffect(()=>{if(!enabled||!company||!session){setResult(null);return;}const controller=new AbortController(),{signal}=controller;
 const finish=update=>{if(!signal.aborted)setResult({session,company,version,load,...update});};
 load(company,session,signal).then(data=>finish({data})).catch(error=>{if(signal.aborted)return;if(error instanceof StockRelationsSessionExpired)expire();else finish({error:error.message||"Les données Gestion Stock Pro sont indisponibles."});});
 return()=>controller.abort();
 },[enabled,company,session,expire,load,version]);
 const current=enabled&&result&&result.session===session&&result.company===company&&result.load===load&&result.version===version?result:null;
 const refresh=useCallback(()=>setVersion(x=>x+1),[]);
 return {company,data:current?.data,error:current?.error,refresh};
}
