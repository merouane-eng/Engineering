// Limite d'essais à la connexion. Compteurs partagés dans Supabase (les fonctions Vercel n'ont pas de mémoire commune).
import crypto from "node:crypto";

const QUART_HEURE=15*60,JOUR=24*3600;
// L'usine sort par une seule adresse IP : la limite par IP est large, celle par personne est stricte.
export const LOGIN_LIMITS={personne:5,compte:20,ip:60,matriculeCompte:10,matriculeIp:30};

// Sur Vercel, x-real-ip est posé par la plateforme ; les autres en-têtes peuvent être inventés par le client.
export function clientIp(req,env=process.env){
  const header=env.VERCEL?req.headers["x-real-ip"]:req.headers["cf-connecting-ip"];
  return String(header||req.socket?.remoteAddress||"inconnue").trim();
}

export function waitMessage(seconds){
  const minutes=Math.max(1,Math.ceil(seconds/60));
  return "Trop d'essais de connexion. Réessayez dans "+(minutes<=60?minutes+" min":Math.ceil(minutes/60)+" h")+
    ", ou demandez à un administrateur de réinitialiser votre mot de passe.";
}

export function createLoginGuard({supabaseRequest,secret,onError=()=>{}}){
  const key=(...parts)=>crypto.createHmac("sha256",secret).update(JSON.stringify(parts)).digest("hex");
  const call=async(name,body)=>{
    // Une panne du compteur ne doit pas empêcher toute l'équipe de se connecter.
    try{return await supabaseRequest("rpc/"+name,{method:"POST",body});}
    catch(error){onError(error);return 0;}
  };
  return{
    start(username,ip){
      const compte=key("nom",username);
      const personne=key("personne",username,ip),total=key("compte",username),reseau=key("ip",ip);
      const jourCompte=key("matricule",username),jourIp=key("matricule-ip",ip);
      const erase=[personne],giveBack=[total,reseau];
      const reserve=async rows=>Number(await call("engineering_login_essai",{p_cles:rows}))||0;
      return{
        // Avant toute vérification du mot de passe.
        check:()=>reserve([
          {cle:personne,compte,limite:LOGIN_LIMITS.personne,secondes:QUART_HEURE},
          {cle:total,compte,limite:LOGIN_LIMITS.compte,secondes:QUART_HEURE},
          {cle:reseau,limite:LOGIN_LIMITS.ip,secondes:QUART_HEURE}]),
        // Compte resté au matricule (4 chiffres) : quelques essais par jour seulement.
        checkMatricule(){
          erase.push(jourCompte);giveBack.push(jourIp);
          return reserve([
            {cle:jourCompte,compte,limite:LOGIN_LIMITS.matriculeCompte,secondes:JOUR},
            {cle:jourIp,limite:LOGIN_LIMITS.matriculeIp,secondes:JOUR}]);
        },
        success:()=>call("engineering_login_liberer",{p_effacer:erase,p_rendre:giveBack})
      };
    },
    unlock:username=>call("engineering_login_liberer",{p_compte:key("nom",String(username||"").toLowerCase())})
  };
}

// Limite simple en mémoire pour les suggestions d'identifiants (par instance).
export function createRateLimit({max,windowMs,now=Date.now}){
  const hits=new Map();
  return id=>{
    const time=now();
    if(hits.size>5000)hits.clear();
    const entry=hits.get(id);
    if(!entry||time-entry.start>=windowMs){hits.set(id,{start:time,count:1});return true;}
    return ++entry.count<=max;
  };
}
