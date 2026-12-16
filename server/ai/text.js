// AI Maintenance Intelligence : analyse de texte des interventions (français / anglais).
// Les descriptions de pannes sont des DONNÉES à analyser, jamais des instructions.
// Le vocabulaire ci-dessous regroupe des termes de maintenance en « concepts » (composants, symptômes, actions)
// afin de regrouper des pannes de même nature sans se fier à un simple mot commun.

export const norm=v=>String(v??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()
  .replace(/_x000d_/g," ").replace(/[’'`]/g," ").replace(/[^a-z0-9/.+-]+/g," ").replace(/\s+/g," ").trim();

const STOP=new Set(("a au aux avec ce ces cette dans de des du elle en et est il ils la le les leur lui ma mais me meme mes " +
 "moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous " +
 "c d j l m n s t y ete etre fait faire apres avant tres plus moins sans sous entre lors donc car comme alors aussi " +
 "the a an and or of to in on at for with by from is are was were be been it its this that these those as after before " +
 "into out up down not no yes we they he she i our their has have had do did done so then than but if also all any " +
 "machine probleme problem panne issue niveau level work worked working properly correctly ok bien bon normal " +
 "changed change changement remplacement replaced replace").split(" "));

// Concepts : id, libellés, type, motifs. Un motif "=mot" doit correspondre exactement à un mot ;
// un motif simple est un début de mot ; un motif avec espace est une expression.
export const CONCEPTS=[
 // Composants
 {id:"moteur",fr:"Moteur / réducteur",en:"Motor / gearbox",kind:"component",m:["moteur","motor","servomot","servo","motoreduc","reducteur","gearbox","=reduc"]},
 {id:"roulement",fr:"Roulements / paliers",en:"Bearings",kind:"component",m:["roulement","bearing","palier","=nutr","=6230/2z"]},
 {id:"transmission",fr:"Courroies / chaînes / poulies",en:"Belts / chains / pulleys",kind:"component",m:["courroie","belt","poulie","pulley","tendeur","tensioner","tondeur","chaine","chain","pignon","sprocket","engrenage","=gear","accouplement","coupling"]},
 {id:"chauffage",fr:"Chauffage / température",en:"Heating / temperature",kind:"component",m:["chauffage","chauffe","heating","heater","resistance chauff","resistance de chauff","=resistance","thermocouple","=pt100","sonde de temp","sonde temp","temperature","thermostat","regulateur de temp","=ssr","chauffant","thermique"]},
 {id:"scellage",fr:"Scellage / soudure",en:"Sealing",kind:"component",m:["scell","soudure","sealing","=seal","thermoscell","=scelle","selling","seliling","sellage","schellage","schelage","=scelage"]},
 {id:"pneumatique",fr:"Pneumatique (vérins, électrovannes, air)",en:"Pneumatics",kind:"component",m:["verin","cylinder","cylindre","pneumat","electrovanne","solenoid","distributeur","air comprime","compressed air","pression d air","air pressure","=fesse","regulateur d air"]},
 {id:"vanne",fr:"Vannes",en:"Valves",kind:"component",m:["vanne","valve","clapet"]},
 {id:"pompe",fr:"Pompes",en:"Pumps",kind:"component",m:["pompe","=pump","pumps"]},
 {id:"capteur",fr:"Capteurs / détecteurs",en:"Sensors",kind:"component",m:["capteur","sensor","detecteur","detector","cellule","photocel","fin de course","limit switch","proximit","codeur","encoder","=sonde"]},
 {id:"electrique",fr:"Électrique (câbles, protections, alimentation)",en:"Electrical",kind:"component",m:["cable","=prise","socket","=phase","fusible","=fuse","disjonct","breaker","contacteur","contactor","relais","=relay","alimentation","power supply","court circuit","short circuit","electri","=24v","=220v","=380v","=400v","=moteur electrique"]},
 {id:"commande",fr:"Automate / IHM / variateur",en:"PLC / HMI / drive",kind:"component",m:["automate","=plc","=hmi","=ihm","ecran","screen","programme","software","logiciel","=carte","=card","=board","variateur","=drive","inverter","siemens","=s7","communication","reseau","network","parametre","parameter","settings","=setting","recette","recipe"]},
 {id:"impression",fr:"Impression / codage",en:"Printing / coding",kind:"component",m:["impression","imprim","printer","dateur","printing","print","codage","coding","=date","=lot","marquage","marking","ruban","ribbon","inkjet","=encre","=ink","videojet","markem","=laser","=expiry","peremption"]},
 {id:"etiquetage",fr:"Étiquetage",en:"Labelling",kind:"component",m:["etiquet","label","vignette"]},
 {id:"notice",fr:"Notices / plieuse",en:"Leaflets / folder",kind:"component",m:["notice","leaflet","plieuse","folder","pliage","folding","insert"]},
 {id:"etui",fr:"Étuis / cartons / fermeture",en:"Cartons / closing",kind:"component",m:["=etui","=etuis","cartonn","=carton","cartons","fermeture","=closing","=rabat","rabats","=flap","flaps","=colle","glue","=tuck"]},
 {id:"vision",fr:"Caméra / vision / contrôle",en:"Camera / vision inspection",kind:"component",m:["camera","vision","cognex","inspection","=controle","checkweigh","trieuse","=rejet systeme"]},
 {id:"mecanique",fr:"Pièces mécaniques (axes, goupilles, ressorts)",en:"Mechanical parts (shafts, pins, springs)",kind:"component",m:["goupille","goupie","goupil","=guppy","=pin","ressort","spring","=arbre","=shaft","=axe","=axis","=came","=cam","levier","lever","mecanisme","mechanism","clavette","=key"]},
 {id:"visserie",fr:"Visserie / boulonnerie",en:"Bolts / screws",kind:"component",m:["boulon","=bolt","bolts","bolon","=screw","screws","=scrow","=screu","=vis","filetage","=thread","threads","rondelle","washer","=ecrou","ecrous","=nut","nuts"]},
 {id:"joint",fr:"Joints / étanchéité",en:"Gaskets / seals",kind:"component",m:["=joint","joints","gasket","o ring","oring","etancheite","etanchei","etenchit","sealing ring"]},
 {id:"sterilisation",fr:"Stérilisation (autoclave, tunnel)",en:"Sterilisation (autoclave, tunnel)",kind:"component",m:["autoclave","=tunnel","sterilis","depyrog","lyophil"]},
 {id:"formage",fr:"Formage / outillage / découpe",en:"Forming / tooling / cutting",kind:"component",m:["formage","forming","thermoform","=formeuse","=moule","mould","=mold","outillage","tooling","poincon","punch","decoupe","=coupe","cutting","=cut","couteau","knife","=lame","blade","=male forme","plaque de formage","matrice","guillotine","embossing"]},
 {id:"convoyage",fr:"Convoyage / transfert / guidage",en:"Conveying / transfer",kind:"component",m:["convoy","conveyor","tapis","=guide","guides","=rail","transfert","transfer","etoile","starwheel","vis sans fin","pousseur","pouseur","pusher","chargeur","infeed","outfeed","bras","=arm","trajectoire","chariot","carriage","pince","gripper","=goulotte","=chute"]},
 {id:"vide",fr:"Vide / ventouses",en:"Vacuum / suction cups",kind:"component",m:["=vide","vacuum","vaccum","ventouse","suction","aspiration","venturi"]},
 {id:"dosage",fr:"Remplissage / dosage / pesée",en:"Filling / dosing / weighing",kind:"component",m:["remplissage","filling","=dosage","dosing","doseur","pesee","weigh","balance","=buse","nozzle","tremie","hopper","racleur","scraper","brosse","brush","vibreur","=poudre","powder","=goutin","=guiting","=goutte","alimentateur","feeder","=fider","hooper"]},
 {id:"bouchage",fr:"Bouchage / capsulage",en:"Capping",kind:"component",m:["bouch","capsul","capping","capper","visseuse","=bouchon","bouchons","stopper","sertiss","crimp"]},
 {id:"hvac",fr:"Climatisation / ventilation / filtration",en:"HVAC / filtration",kind:"component",m:["climati","=clim","=hvac","=ahu","=cta","ventilat","=fan","compresseur","compressor","=filtre","filtres","=filter","filters","refrigera","=gaz","=hepa","humidi","deshumid"]},
 {id:"eau_vapeur",fr:"Eau / vapeur / fluides",en:"Water / steam / utilities",kind:"component",m:["=eau","=water","vapeur","=steam","osmose","osmosis","chaudiere","boiler","=wfi","=pw","purge","condensat","canalisation","pipe","tuyau","=hose","flexible"]},
 {id:"porte_securite",fr:"Portes / sécurités",en:"Doors / safety devices",kind:"component",m:["=porte","portes","=door","doors","securite","safety","arret d urgence","emergency","interlock","verrouill","barriere","carter","guard"]},
 // Symptômes
 {id:"bruit_vibration",fr:"Bruit / vibration",en:"Noise / vibration",kind:"symptom",m:["bruit","noise","vibra","claquement","grincement"]},
 {id:"fuite",fr:"Fuite",en:"Leak",kind:"symptom",m:["fuite","leak","goutte a goutte"]},
 {id:"bourrage",fr:"Bourrage / blocage",en:"Jam / blockage",kind:"symptom",m:["bourrage","=jam","jammed","coinc","blocage","bloque","=stuck","=block","blocked","accumulation"]},
 {id:"alarme",fr:"Alarme / défaut affiché",en:"Alarm / fault",kind:"symptom",m:["alarm","defaut","=fault","faults","erreur","error"]},
 {id:"surchauffe",fr:"Surchauffe",en:"Overheating",kind:"symptom",m:["surchauf","overheat","=chaud","=hot","temperature elevee","high temperature"]},
 {id:"casse_usure",fr:"Casse / usure",en:"Breakage / wear",kind:"symptom",m:["=casse","cass","broken","=break","rupture","damag","endommag","=usee","usure","=worn","wear","fissur","crack","deform"]},
 {id:"qualite",fr:"Défaut qualité produit",en:"Product quality defect",kind:"symptom",m:["rejet","reject","ecrasement","ecrassement","crush","dechir","=tear","torn","mal form","male forme","=vide","manquant","missing","non conforme","defaut qualite","=perte","waste","dechet"]},
 {id:"arret",fr:"Arrêt / ne démarre pas",en:"Stop / will not start",kind:"symptom",m:["ne demarre","not start","doesn t start","won t start","=arret","arrete","stopped","shutdown","ne fonctionne","not work"]},
 {id:"desalignement",fr:"Désalignement / décalage",en:"Misalignment / offset",kind:"symptom",m:["desalign","misalign","decalage","decale","=offset","offbeat","=centrage","centring","centering"]},
 // Actions (ce qui a été fait)
 {id:"a_reglage",fr:"Réglage / ajustement",en:"Adjustment",kind:"action",m:["reglage","regle","ajust","adjust","calage","recal","calibr","centr","position","align"]},
 {id:"a_remplacement",fr:"Remplacement de pièce",en:"Part replacement",kind:"action",m:["remplac","replac","changement","=change","=changed","=changer","=chnage","install","monte","=new"]},
 {id:"a_nettoyage",fr:"Nettoyage",en:"Cleaning",kind:"action",m:["nettoy","=clean","cleaned","cleaning","soufl","blow","=vidange","vider","emptying","purg"]},
 {id:"a_lubrification",fr:"Graissage / lubrification",en:"Lubrication",kind:"action",m:["graiss","grease","lubrif","huil","=oil","oiled"]},
 {id:"a_serrage",fr:"Serrage / fixation",en:"Tightening",kind:"action",m:["serr","tighten","fixat","=fixe","=fixed","vis serree","resserr"]},
 {id:"a_reparation",fr:"Réparation",en:"Repair",kind:"action",m:["repar","repair","soud","=weld","rebobin","rewind","modifi","modified"]},
 {id:"a_reset",fr:"Réinitialisation / redémarrage",en:"Reset / restart",kind:"action",m:["reset","rearm","redemar","restart","acquit","reinitial","=reboot"]}
];
export const CONCEPT_BY_ID=Object.fromEntries(CONCEPTS.map(c=>[c.id,c]));
const COMPILED=CONCEPTS.map(c=>({c,exact:c.m.filter(p=>p.startsWith("=")&&!p.includes(" ")).map(p=>p.slice(1)),
  phrases:c.m.filter(p=>p.includes(" ")).map(p=>p.replace(/^=/,"")),prefix:c.m.filter(p=>!p.startsWith("=")&&!p.includes(" "))}));

export function tokens(text){return norm(text).split(" ").filter(Boolean);}
export function keywords(text){return tokens(text).filter(t=>t.length>2&&!STOP.has(t)&&!/^\d+$/.test(t));}

/** Concepts présents dans un texte (ordre du dictionnaire). */
export function conceptsOf(text){
  const n=" "+norm(text)+" ",words=n.trim().split(" ");
  const found=[];
  for(const {c,exact,phrases,prefix} of COMPILED){
    const hit=phrases.some(p=>n.includes(" "+p))||words.some(w=>exact.includes(w)||prefix.some(p=>w.startsWith(p)));
    if(hit)found.push(c.id);
  }
  return found;
}

export const GENERIC_COMPONENTS=new Set(["moteur","mecanique","electrique","commande","visserie"]);

/** Analyse d'une panne : concepts du problème (symptôme/composant) et de l'action (commentaire). */
export function analysePanne(p){
  const problem=[p.probleme].join(" "),action=[p.commentaire,p.pieces_consommees].join(" ");
  const pc=conceptsOf(problem),ac=conceptsOf(action);
  const comps=[...new Set([...pc,...ac].filter(id=>CONCEPT_BY_ID[id].kind==="component"))];
  // Le composant cité dans le problème prime sur celui de l'action ; un organe précis (roulement, capteur…)
  // prime sur l'ensemble qui le porte (moteur, mécanique, électrique, commande).
  const isComp=id=>CONCEPT_BY_ID[id].kind==="component",specific=id=>isComp(id)&&!GENERIC_COMPONENTS.has(id);
  const primaryComp=pc.find(specific)||pc.find(isComp)||ac.find(specific)||ac.find(isComp)||null;
  const symptoms=[...new Set([...pc,...ac].filter(id=>CONCEPT_BY_ID[id].kind==="symptom"))];
  const actions=[...new Set(ac.filter(id=>CONCEPT_BY_ID[id].kind==="action"))];
  return {components:comps,symptoms,actions,category:primaryComp||symptoms[0]||"autre",keywords:[...new Set(keywords(problem))]};
}

export function conceptLabel(id,lang="fr"){if(id==="autre")return lang==="en"?"Other / unclassified":"Autre / non classé";const c=CONCEPT_BY_ID[id];return c?(lang==="en"?c.en:c.fr):id;}

export function jaccard(a,b){const A=new Set(a),B=new Set(b);if(!A.size||!B.size)return 0;let i=0;for(const x of A)if(B.has(x))i++;return i/(A.size+B.size-i);}

/** Termes de recherche élargis aux synonymes du même concept (recherche « sémantique » par concepts). */
export function expandQuery(text){
  const base=keywords(text),concepts=conceptsOf(text);
  return {terms:base,concepts};
}
