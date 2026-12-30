// Politique d'accès partagée entre React et l'API.
// Les autorisations sont toujours recalculées côté serveur depuis Supabase.
export const normAccess=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ");
export const nameAccess=value=>normAccess(value).replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
export const isAdmin=user=>user?.role==="admin";
// Périmètre métier Instrumentation : un administrateur conserve ses droits globaux.
export const isInstrumentation=user=>!isAdmin(user)&&normAccess(user?.service)==="instrumentation";
export const INSTRUMENTATION_PM_LOCATIONS=Object.freeze([
 "QC__S01","MICROBIOLOGIE__S01","INSTRUMENTATIONS__S01"
]);
export const pmLocationsForUser=(user,locations)=>isInstrumentation(user)
 ? [...INSTRUMENTATION_PM_LOCATIONS] : [...(locations||[])];
// Skill matrix : réservée aux superviseurs, managers et administrateurs (pas aux shift leaders ni techniciens).
export const isSkillsManager=user=>isAdmin(user)||/(?:^|\b)(?:superviseur|supervisor|manager)(?:\b|$)/.test(normAccess(user?.fonction))||
 (user?.role==="superviseur"&&!/shift[\s-]*leader/.test(normAccess(user?.fonction)));
// Magasinier : rôle dédié (ou poste « Magasinier ») qui gère les sorties, entrées, transferts et comptages du stock.
export const isMagasinier=user=>!isAdmin(user)&&(user?.role==="magasinier"||/(?:^|\b)(?:magasinier|storekeeper)(?:\b|$)/.test(normAccess(user?.fonction)));
export const isLead=user=>isAdmin(user)||user?.role==="superviseur"||
 /(?:^|\b)(?:superviseur|supervisor|manager)(?:\b|$)|shift[\s-]*leader/.test(normAccess(user?.fonction));

export const ACCESS_MODULES=[
  ["accueil","Accueil",["view"]],
  ["machines","Machines",["view","create","edit"]],
  ["effectif","Effectif RH",["view","create","edit"]],
  ["saisie","Déclaration de panne",["view","create"]],
  ["liste","Liste des pannes",["view","edit"]],
  ["pm","Maintenance préventive",["view","create","edit"]],
  // Valider les PM réalisées : responsables d'office ; délégable à une personne, pour les PM de son service.
  ["pm_validation","PM — valider les PM de son service",["view"]],
  ["operating","Operating Time",["view","create","edit"]],
  // Calculatrice d'heures du formulaire d'ajout : admins d'office, autres comptes sur décision de l'admin.
  ["operating_calculatrice","Operating Time — calculatrice d'heures",["view"]],
  ["sop","SOP",["view","create","edit"]],
  ["stats","Statistiques",["view"]],
  // Module Stock : Voir / Ajouter / Modifier prennent un sens propre à chaque ligne (voir STOCK_RIGHTS).
  ["stock","Stock — pièces et demandes",["view","create","edit"]],
  ["stock_mouvements","Stock — entrées et sorties",["view","create","edit"]],
  ["stock_magasins","Stock — magasins et paramètres",["view","create","edit"]],
  ["stock_transferts","Stock — transferts",["view","create","edit"]],
  ["stock_inventaire","Stock — inventaire physique",["view","create","edit"]],
  ["stock_bons","Stock — demandes de pièces (bons de sortie)",["view","create","edit"]],
  ["stock_couts","Stock — prix des pièces et coûts de maintenance",["view","edit"]],
  // Ouvert par défaut (chaque écran garde ses propres droits) ; l'admin peut masquer la rubrique à une personne.
  ["stock_configuration","Stock — rubrique Configuration",["view"]],
  // Skill matrix : Voir = consulter, Ajouter = évaluer les niveaux, Modifier = configurer machines/compétences.
  ["skills","Skill matrix",["view","create","edit"]],
  // AI Technician Copilot : donné compte par compte par l'admin (Admin et Admin2 y ont toujours accès).
  ["ai_copilot","AI Copilot technicien",["view"]],
  // Gestion de projets : Voir = consulter, Ajouter = créer projets/tâches/éléments, Modifier = modifier et supprimer des éléments.
  // Administrateurs d'office ; autres comptes uniquement sur décision de l'admin (aucun accès par défaut).
  ["projets","Gestion de projets",["view","create","edit"]],
  ["parametres","Paramètres",["view"]]
];
export const ACCESS_ACTIONS=["view","create","edit"];
const CATALOG=new Map(ACCESS_MODULES.map(([id,,actions])=>[id,new Set(actions)]));

// Droits Stock par défaut (hors administrateur) : techniciens = consulter et demander des pièces,
// superviseurs/managers/shift leaders = mouvements, validations, transferts et comptages.
// Créer un magasin et valider les ajustements d'inventaire restent réservés à l'administrateur (délégables).
export const STOCK_RIGHTS={
  stock:{view:"Voir les pièces et le stock",create:"Demander des pièces (WO)",edit:"Gérer le catalogue, les catégories et la compatibilité"},
  stock_mouvements:{view:"Voir les mouvements",create:"Enregistrer entrées, sorties, retours, consommations PM",edit:"Valider les demandes WO et les sorties"},
  stock_magasins:{view:"Voir les magasins",create:"Créer des magasins et emplacements",edit:"Modifier les magasins, les affectations aux unités et les paramètres"},
  stock_transferts:{view:"Voir les transferts",create:"Demander un transfert",edit:"Approuver, expédier, réceptionner"},
  stock_inventaire:{view:"Voir les inventaires",create:"Réaliser les comptages",edit:"Valider les ajustements"},
  stock_bons:{view:"Voir ses demandes de pièces",create:"Demander des pièces (bon de sortie)",edit:"Magasinier : valider et sortir les bons approuvés"},
  stock_couts:{view:"Voir les prix des pièces et les coûts de maintenance",edit:"Saisir et modifier les prix unitaires"},
  stock_configuration:{view:"Voir la rubrique Configuration (magasins, catégories, rapports, paramètres)"}
};
function stockDefault(module,action,lead){
  if(module==="stock")return action==="edit"?lead:true;
  // Techniciens : demande de pièces seulement (pas de consultation des magasins ni des mouvements).
  if(module==="stock_magasins")return action==="view"&&lead;
  if(module==="stock_inventaire"&&action==="edit")return false;
  // Bons de sortie : tout le monde demande ; l'approbation hiérarchique suit la fonction ;
  // la validation magasinier est donnée par l'admin (ou au responsable du magasin).
  if(module==="stock_bons")return action!=="edit";
  return lead;
}
// Accès Stock « demande de pièces seulement » : ni gestion du catalogue, ni mouvements, ni magasins.
// C'est le cas par défaut des techniciens ; l'admin peut élargir leurs droits dans Paramètres.
export const stockDemandeSeule=perm=>!!perm&&!perm.stock?.edit&&!perm.stock_mouvements?.view&&!perm.stock_magasins?.view;

// Droits Stock par défaut du magasinier : sorties des bons approuvés, entrées / sorties / consommations,
// transferts et comptages. La création de magasins et la validation des ajustements d'inventaire restent à l'admin.
function magasinierDefault(module,action){
  if(module==="stock")return true; // y compris la gestion du catalogue
  if(module==="stock_magasins")return action==="view";
  if(module==="stock_inventaire")return action!=="edit";
  if(module==="stock_couts")return false; // délégable par l'admin
  return true; // stock_mouvements, stock_transferts, stock_bons
}
export function defaultPermission(user,module,action="view"){
  if(!CATALOG.get(module)?.has(action))return false;
  // Les paramètres et la gestion des comptes restent strictement réservés aux admins.
  if(module==="sop")return false; // SOP désactivé pour tous, administrateurs compris.
  if(module==="parametres")return isAdmin(user);
  if(module==="effectif")return isAdmin(user)||(action==="view"&&isLead(user));
  if(module==="operating"&&isInstrumentation(user))return false;
  if(module==="ai_copilot")return false; // jamais par défaut : droit donné par l'admin (Admin et Admin2 vérifiés côté serveur)
  if(isAdmin(user))return true;
  if(module==="projets"||module==="operating_calculatrice")return false;
  const lead=isLead(user);
  if(module==="pm_validation")return lead;
  if(module==="stock_configuration")return true;
  if(module.startsWith("stock")&&isMagasinier(user))return magasinierDefault(module,action);
  // Prix et coûts : superviseurs, managers et admins seulement ; la saisie des prix reste à l'admin (délégable).
  if(module==="stock_couts")return action==="view"&&isSkillsManager(user);
  if(module.startsWith("stock"))return stockDefault(module,action,lead);
  if(module==="skills")return action==="edit"?false:isSkillsManager(user);
  if(action==="view")return ["effectif","stats"].includes(module)?lead:true;
  if(module==="machines"||module==="sop")return lead;
  if(module==="effectif")return false;
  if(module==="saisie")return action==="create";
  if(module==="liste")return action==="edit"; // Les règles d'auteur et de département s'appliquent aussi.
  if(module==="pm")return action==="edit"||lead;
  if(module==="operating")return action==="create";
  return false;
}

// Stock réservé : hors administrateurs et liste nominative (table stk_acces), on ne garde que les demandes de pièces.
// "demandes" = demandes de pièces conservées pour tous ; "entier" = module Stock entièrement masqué.
export const STOCK_GATE_MODE="demandes";
const STOCK_RESERVED=["stock_mouvements","stock_magasins","stock_transferts","stock_inventaire","stock_couts"];
function applyStockGate(result,gate){
  if(!gate||gate.member)return;
  const modules=STOCK_GATE_MODE==="entier"?[...STOCK_RESERVED,"stock","stock_bons"]:STOCK_RESERVED;
  for(const m of modules)for(const a of Object.keys(result[m]||{}))result[m][a]=false;
  if(result.stock)result.stock.edit=false;
  if(result.stock_bons)result.stock_bons.edit=false;
}

export function resolvePermissions(user,rules=[],{stockGate=null}={}){
  const result={};
  for(const [module,,actions] of ACCESS_MODULES){
    result[module]={};
    for(const action of actions)result[module][action]=defaultPermission(user,module,action);
  }
  if(isAdmin(user))return result;
  const ids={role:normAccess(user?.role),fonction:normAccess(user?.fonction),
    personne:String(user?.supabase_id||user?.id||"")};
  // Les droits d'une personne prévalent sur son poste, puis sur son rôle.
  for(const scope of ["role","fonction","personne"]){
    const row=Array.isArray(rules)?rules.find(r=>r?.scope===scope&&String(r.subject)===ids[scope]):null;
    if(!row||!row.rules||typeof row.rules!=="object")continue;
    for(const [module,actions] of Object.entries(row.rules)){
      if(!CATALOG.has(module)||module==="parametres"||!actions||typeof actions!=="object")continue;
      if(module==="projets"&&scope!=="personne")continue; // Gestion de projets : liste nominative gérée par les admins.
      for(const [action,choice] of Object.entries(actions)){
        if(module==="sop"||module==="effectif"||(module==="operating"&&isInstrumentation(user))
          ||(module==="stock_couts"&&!isSkillsManager(user)))continue; // restrictions métier non délégables
        if(CATALOG.get(module).has(action)&&typeof choice==="boolean")result[module][action]=choice;
      }
    }
  }
  applyStockGate(result,stockGate);
  // Entrée « Stock » du menu : admins et liste nominative seulement (les pièces restent dans Saisie panne et PM).
  result._stock_module={view:!stockGate||stockGate.member===true};
  for(const [module,,actions] of ACCESS_MODULES){
    if(!result[module].view)for(const action of actions)if(action!=="view")result[module][action]=false;
  }
  return result;
}

export function permissionAllowed(user,module,action="view"){
  if(!CATALOG.get(module)?.has(action))return false;
  if(module==="skills"&&!isSkillsManager(user))return false; // Jamais pour techniciens et shift leaders.
  if(module==="stock_couts"&&!isSkillsManager(user))return false; // Prix et coûts : superviseurs et au-dessus seulement.
  if(module==="sop")return false; // SOP désactivé pour tous, administrateurs compris.
  if(module==="parametres")return isAdmin(user);
  if(module==="effectif")return isAdmin(user)||(action==="view"&&isLead(user));
  if(module==="ai_copilot"&&isAdmin(user))return false; // Admin et Admin2 : liste dédiée côté serveur (server/ai/routes.js)
  if(isAdmin(user))return true;
  const stored=user?.permissions?.[module]?.[action];
  const allow=typeof stored==="boolean"?stored:defaultPermission(user,module,action);
  return action==="view"?allow:allow&&permissionAllowed(user,module,"view");
}
export const stockModuleVisible=user=>isAdmin(user)||(permissionAllowed(user,"stock","view")&&user?.permissions?._stock_module?.view!==false);
export const permittedModule=(user,id)=>id==="stock"?stockModuleVisible(user):permissionAllowed(user,id,"view");
export const canPlanPM=user=>permissionAllowed(user,"pm","create");
export const canManageMachines=user=>permissionAllowed(user,"machines","edit");
export const canReadEffectif=user=>permissionAllowed(user,"effectif","view");
export const canReadStats=user=>permissionAllowed(user,"stats","view");

export const sameDepartment=(user,department)=>Boolean(normAccess(user?.service)&&normAccess(department)===normAccess(user?.service));
export const machineInDepartment=(user,machine)=>isAdmin(user)||!String(machine?.departement||"").trim()||sameDepartment(user,machine.departement);
export const panneInDepartment=(user,panne)=>isAdmin(user)||sameDepartment(user,panne?.service);
export const pmInDepartment=(user,pm)=>isAdmin(user)||sameDepartment(user,pm?.service_intervenant);
export function employeeOwnsPanne(user,panne){
 const ownId=String(user?.supabase_id||user?.id||"");
 if(panne?.cree_par_effectif_id)return Boolean(ownId&&String(panne.cree_par_effectif_id)===ownId);
 const names=[nameAccess([user?.nom,user?.prenom].filter(Boolean).join(" ")),nameAccess([user?.prenom,user?.nom].filter(Boolean).join(" "))].filter(Boolean);
 return names.includes(nameAccess(panne?.technicien));
}
export const panneEditable=(user,panne)=>isAdmin(user)||(panneInDepartment(user,panne)&&(isLead(user)||employeeOwnsPanne(user,panne)));
export const userStockDemandeSeule=user=>stockDemandeSeule({stock:{edit:permissionAllowed(user,"stock","edit")},
  stock_mouvements:{view:permissionAllowed(user,"stock_mouvements","view")},stock_magasins:{view:permissionAllowed(user,"stock_magasins","view")}});
