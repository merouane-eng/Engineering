import { Paged } from "../../table/Pager.jsx";
import React, {useEffect, useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip} from "recharts";
import {Gauge, KeyRound, Save, Trash2, PlugZap, Settings2, Coins, ShieldCheck, Info} from "lucide-react";
import {useT, useAi, useFetch, Card, Kpi, Loading, ErrorBox, fmtDate, fmtNum, Empty, CHART} from "../aiShared.jsx";

const OPS={assistant:"AI Assistant",causes_ia:"Root Cause (IA)",rapport:"AI Report",test_connexion:"Test"};

function Usage(){
  const t=useT();
  const {data,loading,error,reload}=useFetch("/api/ai/usage");
  if(loading&&!data)return <Loading label={t("Lecture de la consommation…","Loading usage…")}/>;
  if(error)return <ErrorBox error={error} onRetry={reload}/>;
  const d=data;const l=d.limites||{};
  const pctCost=l.coutMoisUsd?Math.min(100,Math.round(d.mois.cout/l.coutMoisUsd*100)):0;
  return <>
    <div className="aimi-kpis">
      <Kpi icon={Gauge} label={t("Requêtes IA aujourd'hui","AI requests today")} value={`${d.aujourdhui.requetes} / ${l.requetesJour??"∞"}`} sub={t(`${d.aujourdhui.cache} servies par le cache`,`${d.aujourdhui.cache} served from cache`)} tone="ai"/>
      <Kpi label={t("Requêtes ce mois","Requests this month")} value={d.mois.requetes} sub={t(`${d.mois.cache} cache · ${d.mois.erreurs} erreurs`,`${d.mois.cache} cache · ${d.mois.erreurs} errors`)}/>
      <Kpi label={t("Jetons ce mois (entrée / sortie)","Tokens this month (in / out)")} value={fmtNum(d.mois.tokensEntree,0)+" / "+fmtNum(d.mois.tokensSortie,0)}/>
      <Kpi icon={Coins} label={t("Coût estimé ce mois","Estimated cost this month")} value={"$"+fmtNum(d.mois.cout,4)} sub={t(`${pctCost} % de la limite ($${l.coutMoisUsd??"—"})`,`${pctCost}% of limit ($${l.coutMoisUsd??"—"})`)} tone={pctCost>=90?"crit":pctCost>=70?"warn":"ok"}/>
      <Kpi label={t("Analyses enregistrées (90 j)","Saved analyses (90 d)")} value={d.analyses.total} sub={t(`${d.analyses.ia} avec IA`,`${d.analyses.ia} with AI`)}/>
      {d.neurones&&<Kpi label={t("Quota gratuit Cloudflare aujourd'hui","Cloudflare free quota today")} value={fmtNum(d.neurones.aujourdhui,0)+" / "+fmtNum(d.neurones.gratuitParJour,0)} sub={t("neurones estimés, remis à zéro à 1 h","estimated neurons, reset at 1 AM")} tone={d.neurones.aujourdhui>=d.neurones.gratuitParJour*0.8?"warn":"ok"}/>}
      <Kpi label={t("Modèle utilisé","Model in use")} value={d.modele||t("non configuré","not configured")} tone="text"/>
    </div>
    <div className="aimi-grid2">
      <Card title={t("Consommation par jour (30 derniers jours)","Daily usage (last 30 days)")}>
        {d.parJour.length?<ResponsiveContainer width="100%" height={200}><BarChart data={d.parJour}><XAxis dataKey="date" tick={{fontSize:10,fill:"var(--apx-muted)"}} tickFormatter={v=>String(v).slice(5)}/><YAxis allowDecimals={false} tick={{fontSize:10,fill:"var(--apx-muted)"}}/>
          <Tooltip {...CHART.tooltip} formatter={(v,k)=>k==="cout"?"$"+fmtNum(v,4):v}/><Bar dataKey="requetes" name={t("Requêtes","Requests")} fill={CHART.blue} isAnimationActive={false}/></BarChart></ResponsiveContainer>:<Empty>{t("Aucune requête IA pour le moment.","No AI request yet.")}</Empty>}
      </Card>
      <Card title={t("Historique des requêtes","Request history")}>
        {d.historique.length?<Paged rows={d.historique}>{pageRows=><div className="aimi-scroll short"><table className="aimi-table"><thead><tr><th>{t("Date","Date")}</th><th>Admin</th><th>{t("Opération","Operation")}</th><th>{t("Modèle","Model")}</th><th>Tokens</th><th>{t("Coût","Cost")}</th><th>{t("Statut","Status")}</th></tr></thead>
          <tbody>{pageRows.map(r=><tr key={r.id}><td>{fmtDate(r.cree_le)}</td><td>{r.admin_nom||"—"}</td><td>{OPS[r.operation]||r.operation}</td><td className="muted">{r.modele||"—"}</td><td>{r.depuis_cache?t("cache","cache"):fmtNum(Number(r.tokens_entree||0)+Number(r.tokens_sortie||0),0)}</td><td>{r.cout_estime?"$"+fmtNum(r.cout_estime,4):"—"}</td>
            <td><span className={"aimi-chip "+(r.statut==="ok"?"ok":"crit")} title={r.erreur||""}>{r.statut}</span></td></tr>)}</tbody></table></div>}</Paged>:<Empty>—</Empty>}
      </Card>
    </div>
  </>;
}

function Settings({reloadStatus}){
  const t=useT();const {api}=useAi();
  const {data,loading,error,reload}=useFetch("/api/ai/parametres");
  const [cfg,setCfg]=useState(null);
  const [key,setKey]=useState("");const [account,setAccount]=useState("");const [keyProvider,setKeyProvider]=useState("cloudflare");
  const [msg,setMsg]=useState({});const [busy,setBusy]=useState("");
  useEffect(()=>{if(data){setCfg(JSON.parse(JSON.stringify(data.config)));setKeyProvider(data.config.fournisseur||data.cle.fournisseur||"cloudflare");}},[data]);
  if(loading&&!data)return <Loading label={t("Lecture des paramètres…","Loading settings…")}/>;
  if(error)return <ErrorBox error={error} onRetry={reload}/>;
  if(!cfg)return null;
  const prov=data.fournisseurs.find(f=>f.id===cfg.fournisseur)||data.fournisseurs[0];
  const set=(path,v)=>{const next={...cfg};if(path.includes(".")){const [a,b]=path.split(".");next[a]={...next[a],[b]:v};}else next[path]=v;setCfg(next);};
  const model=cfg.modele||prov.modeleParDefaut;
  const price=cfg.prix?.[model]||data.prixParDefaut[model]||["",""];
  const setPrice=(i,v)=>{const p=[...price];p[i]=v===""?"":Number(v);setCfg({...cfg,prix:{...(cfg.prix||{}),[model]:p}});};
  async function run(name,fn){setBusy(name);setMsg({});try{const m=await fn();setMsg({[name]:{ok:true,text:m}});}catch(e){setMsg({[name]:{ok:false,text:e.message}});}finally{setBusy("");}}
  const saveConfig=()=>run("config",async()=>{await api("/api/ai/parametres",{method:"PUT",body:JSON.stringify(cfg)});reload();reloadStatus?.();return t("Paramètres enregistrés.","Settings saved.");});
  const cf=keyProvider==="cloudflare";
  const fullKey=cf?account.trim()+":"+key.trim():key;
  const keyReady=cf?/^[0-9a-f]{32}$/i.test(account.trim())&&key.trim().length>=20:Boolean(key);
  const saveKey=()=>run("cle",async()=>{const r=await api("/api/ai/parametres/cle",{method:"PUT",body:JSON.stringify({fournisseur:keyProvider,cle:fullKey})});setKey("");setAccount("");reload();reloadStatus?.();return t("Clé enregistrée côté serveur : ","Key stored server-side: ")+r.apercu;});
  const deleteKey=()=>{if(!window.confirm(t("Retirer la clé API enregistrée ?","Remove the stored API key?")))return;run("cle",async()=>{await api("/api/ai/parametres/cle/supprimer",{method:"POST"});reload();reloadStatus?.();return t("Clé retirée.","Key removed.");});};
  const testKey=()=>run("test",async()=>{const r=await api("/api/ai/parametres/test",{method:"POST"});if(!r.ok)throw new Error(r.message);reloadStatus?.();return r.message;});
  const Msg=({k})=>msg[k]?<span className={"aimi-chip "+(msg[k].ok?"ok":"crit")}>{msg[k].text}</span>:null;
  return <div className="aimi-grid2">
    <Card title={t("Clé API (serveur uniquement)","API key (server only)")} icon={KeyRound}>
      <div className={"aimi-banner "+(data.cle.presente?"ai":"warn")}><ShieldCheck/><span>{data.cle.presente?
        t(`Clé active (${data.cle.source==="environnement"?"variable d'environnement du serveur":"chiffrée dans la base"}) : ${data.cle.apercu||"••••"}`,`Active key (${data.cle.source==="environnement"?"server environment variable":"encrypted in database"}): ${data.cle.apercu||"••••"}`)
        :t("Aucune clé API lisible sur cette version. La version test et la production gardent chacune leur clé : saisissez-la une fois ici.","No readable API key on this version. The test version and production each keep their own key: enter it once here.")}</span></div>
      {data.cle.modifieeLe&&<p className="aimi-note">{t("Dernière modification","Last change")} : {fmtDate(data.cle.modifieeLe)} — {data.cle.modifieePar}</p>}
      <div className="aimi-filters">
        <label><span>{t("Fournisseur","Provider")}</span><select value={keyProvider} onChange={e=>setKeyProvider(e.target.value)}>{data.fournisseurs.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        {cf&&<label className="wide"><span>{t("ID de compte Cloudflare","Cloudflare account ID")}</span><input autoComplete="off" spellCheck={false} value={account} onChange={e=>setAccount(e.target.value)} placeholder={t("32 caractères","32 characters")}/></label>}
        <label className="wide"><span>{cf?t("Jeton API Workers AI","Workers AI API token"):t("Nouvelle clé API","New API key")}</span><input type="password" autoComplete="off" spellCheck={false} value={key} onChange={e=>setKey(e.target.value)} placeholder={cf?"":keyProvider==="anthropic"?"sk-ant-…":"sk-…"}/></label>
      </div>
      <div className="aimi-actions-row">
        <button type="button" className="aimi-btn primary" disabled={!keyReady||busy==="cle"} onClick={saveKey}><Save/>{t("Enregistrer la clé","Save key")}</button>
        {data.cle.source==="parametres"&&<button type="button" className="aimi-btn" disabled={busy==="cle"} onClick={deleteKey}><Trash2/>{t("Retirer","Remove")}</button>}
        <button type="button" className="aimi-btn" disabled={!data.cle.presente||busy==="test"} onClick={testKey}><PlugZap/>{busy==="test"?t("Test…","Testing…"):t("Tester la connexion","Test connection")}</button>
      </div>
      <Msg k="cle"/><Msg k="test"/>
      {cf&&<ol className="aimi-ul aimi-note">
        <li>{t("Sur dash.cloudflare.com, ouvrez Workers AI : l'ID de compte s'affiche (bouton « Use REST API »).","On dash.cloudflare.com open Workers AI: the account ID is shown (\"Use REST API\" button).")}</li>
        <li>{t("Créez un jeton API avec le modèle « Workers AI » (permission Workers AI : lecture), puis copiez-le ici.","Create an API token from the \"Workers AI\" template (Workers AI: read), then paste it here.")}</li>
        <li>{t("Offre gratuite : 10 000 neurones par jour, environ 25 à 30 questions avec Llama 3.3 70B. Aucune carte bancaire n'est nécessaire.","Free plan: 10,000 neurons per day, about 25 to 30 questions with Llama 3.3 70B. No credit card needed.")}</li>
      </ol>}
      <p className="aimi-note">{t("La clé est envoyée une seule fois au serveur, chiffrée (AES-256-GCM) puis jamais renvoyée au navigateur. Seul un aperçu masqué est affiché. Des variables d'environnement du serveur (CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_AI_TOKEN, ou ANTHROPIC_API_KEY) sont prioritaires.","The key is sent once to the server, encrypted (AES-256-GCM) and never sent back to the browser. Only a masked preview is shown. Server environment variables (CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN, or ANTHROPIC_API_KEY) take precedence.")}</p>
    </Card>
    <Card title={t("Moteur et limites","Engine and limits")} icon={Settings2}>
      <div className="aimi-filters">
        <label><span>{t("Fournisseur","Provider")}</span><select value={cfg.fournisseur} onChange={e=>setCfg({...cfg,fournisseur:e.target.value,modele:""})}>{data.fournisseurs.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="wide"><span>{t("Modèle","Model")}</span>{prov.modeles.length?<select value={cfg.modele||""} onChange={e=>set("modele",e.target.value)}><option value="">{prov.modeleParDefaut} ({t("par défaut","default")})</option>{prov.modeles.filter(m=>m!==prov.modeleParDefaut).map(m=><option key={m} value={m}>{m}</option>)}</select>
          :<input value={cfg.modele||""} placeholder={prov.modeleParDefaut} onChange={e=>set("modele",e.target.value.trim())}/>}</label>
        <label><span>{t("Effort d'analyse","Analysis effort")}</span><select value={cfg.effort} onChange={e=>set("effort",e.target.value)}>{["low","medium","high"].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
        <label><span>{t("Langue des réponses","Answer language")}</span><select value={cfg.langue} onChange={e=>set("langue",e.target.value)}><option value="auto">{t("Auto (langue de la question)","Auto (question language)")}</option><option value="fr">Français</option><option value="en">English</option></select></label>
        <label><span>{t("Requêtes IA / jour","AI requests / day")}</span><input type="number" min="0" value={cfg.limites.requetesJour} onChange={e=>set("limites.requetesJour",Number(e.target.value))}/></label>
        <label><span>{t("Coût max / mois (USD)","Max cost / month (USD)")}</span><input type="number" min="0" step="1" value={cfg.limites.coutMoisUsd} onChange={e=>set("limites.coutMoisUsd",Number(e.target.value))}/></label>
        <label><span>{t("Questions Copilot / jour / compte","Copilot questions / day / account")}</span><input type="number" min="0" max="500" value={cfg.limites.copilotParJour??15} onChange={e=>set("limites.copilotParJour",Number(e.target.value))}/></label>
        <label><span>{t("Sources max envoyées","Max sources sent")}</span><input type="number" min="5" max="120" value={cfg.limites.maxSources} onChange={e=>set("limites.maxSources",Number(e.target.value))}/></label>
        <label><span>{t("Seuil panne répétitive (occurrences)","Repeated failure threshold (occurrences)")}</span><input type="number" min="2" max="20" value={cfg.seuils.minOccurrences} onChange={e=>set("seuils.minOccurrences",Number(e.target.value))}/></label>
        {cfg.fournisseur!=="cloudflare"&&<><label><span>{t("Prix entrée $/M jetons","Input price $/M tokens")}</span><input type="number" min="0" step="0.01" value={price[0]} onChange={e=>setPrice(0,e.target.value)}/></label>
        <label><span>{t("Prix sortie $/M jetons","Output price $/M tokens")}</span><input type="number" min="0" step="0.01" value={price[1]} onChange={e=>setPrice(1,e.target.value)}/></label></>}
      </div>
      <div className="aimi-actions-row"><button type="button" className="aimi-btn primary" disabled={busy==="config"} onClick={saveConfig}><Save/>{t("Enregistrer les paramètres","Save settings")}</button><Msg k="config"/></div>
      <div className="aimi-banner muted"><Info/><span>{t("Aucune analyse IA automatique : chaque appel au modèle est déclenché par un administrateur. Les réponses identiques sont réutilisées depuis le cache pendant 7 jours. Une fois la limite atteinte, seuls les moteurs statistiques restent disponibles.","No automatic AI analysis: every model call is triggered by an administrator. Identical answers are reused from cache for 7 days. Once a limit is reached, only statistical engines remain available.")}</span></div>
      {data.modifieLe&&<p className="aimi-note">{t("Paramètres modifiés le","Settings changed on")} {fmtDate(data.modifieLe)} — {data.modifiePar}</p>}
    </Card>
  </div>;
}

export default function UsageSettings({reloadStatus,focus}){
  const t=useT();const [tab,setTab]=useState(focus?.onglet||"usage");
  return <div className="aimi-section">
    <div className="aimi-head"><h2>AI Usage & Settings</h2><p>{t("Consommation, coûts, quotas et configuration du moteur IA. Accès réservé à Admin et Admin2.","Usage, costs, quotas and AI engine configuration. Restricted to Admin and Admin2.")}</p></div>
    <div className="aimi-reptypes">{[["usage",t("Consommation","Usage")],["settings","AI Settings"]].map(([id,l])=><button type="button" key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{l}</button>)}</div>
    {tab==="usage"?<Usage/>:<Settings reloadStatus={reloadStatus}/>}
  </div>;
}
