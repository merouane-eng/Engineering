import { useEffect, useState } from "react";
import { lookupProject } from "./projects/projectI18n.js";
import { DISPLAY_FR, normalize, translateText, translateValue } from "./i18nLookup.js";

export { translateText };
const ATTRS=["placeholder","title","aria-label","aria-description","alt","label","data-label"];
// Preserve the original FR source per DOM node so toggling languages never
// guesses a reverse translation (e.g. multiple French statuses -> "Closed").
const textOrigins=new WeakMap();
const attrOrigins=new WeakMap();
// Gestion de projets (blocs .prj) : son propre dictionnaire passe avant le dictionnaire général.
// Mouvements du personnel (Effectif) : « Entrée » et « Sortie » ont ici un autre sens que dans le Stock.
const STAFF_MOVES_EN={"Entrée":"Active","Recrutements":"Active","Sortie":"Inactive","Départs":"Inactive"};
function translateIn(element,source){
  const staff=element?.closest(".ef-moves")?STAFF_MOVES_EN[normalize(source)]:null;
  if(staff)return String(source).replace(normalize(source),staff);
  const project=element?.closest(".prj")?lookupProject(source):null;
  if(project===null)return translateValue(source,"en");
  const text=String(source);
  return text.match(/^\s*/)[0]+project+text.match(/\s*$/)[0];
}
function translateDOM(root,language){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{
    acceptNode(node){
      const parent=node.parentElement;
      if(!parent||parent.closest("script,style,textarea,[contenteditable='true'],[data-i18n-skip]"))
        return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
    const current=node.nodeValue||"";
    const cached=textOrigins.get(node);
    const source=cached&&cached.rendered===current?cached.source:current;
    const key=normalize(source);
    const next=language==="fr"?(DISPLAY_FR[key]?String(source).replace(key,DISPLAY_FR[key]):source):translateIn(node.parentElement,source);
    textOrigins.set(node,{source,rendered:next});
    if(next!==current)node.nodeValue=next;
  }
  root.querySelectorAll("*").forEach(element=>{
    if(element.closest("[data-i18n-skip]"))return;
    const cache=attrOrigins.get(element)||{};
    for(const attr of ATTRS){
      const original=element.getAttribute(attr);
      if(!original)continue;
      const previous=cache[attr];
      const source=previous&&previous.rendered===original?previous.source:original;
      const key=normalize(source);
    const next=language==="fr"?(DISPLAY_FR[key]?String(source).replace(key,DISPLAY_FR[key]):source):translateIn(element,source);
      cache[attr]={source,rendered:next};
      if(next!==original)element.setAttribute(attr,next);
    }
    attrOrigins.set(element,cache);
  });
}
let dialogsWrapped=false;
function wrapDialogs(){
  if(dialogsWrapped||typeof window==="undefined")return;
  dialogsWrapped=true;
  for(const name of ["confirm","prompt","alert"]){
    const original=window[name];
    if(typeof original!=="function")continue;
    window[name]=function(message,...rest){return original.call(window,translateText(message),...rest);};
  }
}
export function useLanguage(){
  const [language,setLanguageState]=useState(()=>{
    try{return localStorage.getItem("engineering_language")==="en"?"en":"fr";}catch{return "fr";}
  });
  const setLanguage=(next)=>{
    const selected=next==="en"?"en":"fr";
    try{localStorage.setItem("engineering_language",selected);}catch{}
    document.documentElement.lang=selected;
    setLanguageState(selected);
  };
  useEffect(()=>{
    try{localStorage.setItem("engineering_language",language);}catch{}
    document.documentElement.lang=language;
    document.title="SOPHAL GMAO — Engineering Management System";
    wrapDialogs();
    const root=document.getElementById("root");
    if(!root)return;
    let queued=false;
    const config={childList:true,characterData:true,attributes:true,attributeFilter:ATTRS,subtree:true};
    const observer=new MutationObserver(()=>{
      if(queued)return;
      queued=true;
      queueMicrotask(()=>{
        queued=false;
        observer.disconnect();
        translateDOM(root,language);
        observer.observe(root,config);
      });
    });
    translateDOM(root,language);
    observer.observe(root,config);
    return ()=>observer.disconnect();
  },[language]);
  return {language,setLanguage};
}

export function LanguageSwitch({ language, setLanguage, className = "" }) {
  return <div className={`languageSwitch ${className}`} role="group" aria-label="Language">
    <button type="button" className={language === "fr" ? "selected" : ""} aria-pressed={language === "fr"} onClick={() => setLanguage("fr")}><span className="lsFlag" aria-hidden="true">🇫🇷</span> FR</button>
    <button type="button" className={language === "en" ? "selected" : ""} aria-pressed={language === "en"} onClick={() => setLanguage("en")}><span className="lsFlag" aria-hidden="true">🇬🇧</span> EN</button>
  </div>;
}
