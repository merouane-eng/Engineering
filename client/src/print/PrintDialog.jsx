// Fenêtre de choix avant impression de WO / PM (fiches détaillées ou rapport récapitulatif).
import React,{useState} from "react";
import {Printer,X,FileText,TableProperties} from "lucide-react";
import {printRecords} from "./printDocs.js";
import "./print.css";

export default function PrintDialog({type,rows,scopeLabel,onClose}){
  const [mode,setMode]=useState(rows.length===1?"fiches":rows.length>40?"rapport":"fiches"),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const what=type==="pm"?"PM":"work order(s)";
  const go=async()=>{setBusy(true);setErr("");try{await printRecords(type,rows,mode);onClose();}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const opts=[["fiches",FileText,"Fiches détaillées",type==="pm"?"Une fiche par PM et par page : machine, planification, réalisation, pièces, validation et signatures.":"Un ordre de travail par page : machine, chronologie, problème, travaux, pièces et signatures."],
    ["rapport",TableProperties,"Rapport récapitulatif","Un tableau de synthèse avec indicateurs, au format paysage."]];
  return <div className="modalBack" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
    <div className="modal prn-dialog">
      <div className="modalHead"><h3><Printer size={18}/> <span>Imprimer</span> {rows.length} {what}</h3><button type="button" className="iconButton" onClick={onClose} aria-label="Fermer"><X/></button></div>
      {scopeLabel&&<p className="prn-scope">{scopeLabel}</p>}
      <div className="prn-options" role="radiogroup">
        {opts.map(([key,Icon,label,desc])=><label key={key} className={"prn-option"+(mode===key?" active":"")}>
          <input type="radio" name="prn-mode" value={key} checked={mode===key} onChange={()=>setMode(key)}/>
          <span className="prn-icon"><Icon size={20}/></span><span><strong>{label}</strong><small>{desc}</small></span></label>)}
      </div>
      <p className="prn-hint">Le document s'ouvre dans une nouvelle fenêtre, avec le logo et les informations de la société. Choisissez « Enregistrer en PDF » pour obtenir un fichier.</p>
      {err&&<div className="formError">{err}</div>}
      <div className="modalActions"><button type="button" onClick={onClose} disabled={busy}>Annuler</button><button type="button" className="primary" onClick={go} disabled={busy||!rows.length}><Printer size={16}/> {busy?"Préparation…":"Imprimer"}</button></div>
    </div>
  </div>;
}
