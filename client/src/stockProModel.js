const phases = {
  requests: [["En attente", "Approuver", "Approuvée"], ["Approuvée", "Distribuer", "Distribuée"]],
  reservations: [["Réservée", "Distribuer", "Distribuée"]],
  transfers: [["Brouillon", "Approuver", "Approuvé"], ["Approuvé", "Expédier", "En transit"], ["En transit", "Réceptionner", "Réceptionné"]],
  counts: [["Brouillon", "Valider le comptage", "Validé"]],
  purchases: [["Brouillon", "Réceptionner", "Réceptionné"]],
  sales: [["Brouillon", "Valider la vente", "Facturée"]],
  returns: [["Brouillon", "Valider le retour", "Validé"]]
};
const startStatus = {
  requests: "En attente", reservations: "Réservée", transfers: "Brouillon", counts: "Brouillon",
  purchases: "Brouillon", sales: "Brouillon", returns: "Brouillon"
};
const multiLine = new Set(["purchases", "sales", "transfers", "counts"]);
const editableMaster = new Set([
  "items", "categories", "warehouses", "locations", "lots", "serials", "suppliers", "customers",
  "equipment", "projects", "tasks", "teams", "members", "sites", "milestones", "risks", "issues",
  "meetings", "projectDocuments", "changeRequests", "projectRoles"
]);
const positive = new Set(["qty", "amount"]);
const round = value => Math.round((value + Number.EPSILON) * 1000) / 1000;
const number = value => Number(value) || 0;

const rowLabels = {
  items: "Article", categories: "Catégorie", warehouses: "Magasin", locations: "Emplacement", equipment: "Équipement",
  movements: "Mouvement", suppliers: "Fournisseur", customers: "Client", purchases: "Achat", sales: "Vente",
  transfers: "Transfert", counts: "Inventaire", requests: "Demande", reservations: "Réservation",
  returns: "Retour", lots: "Lot", serials: "Numéro de série", repairs: "Réparation", quotes: "Offre fournisseur",
  expenses: "Dépense", payments: "Paiement", compatibility: "Compatibilité", projects: "Projet", tasks: "Tâche",
  sites: "Site", teams: "Service", members: "Utilisateur d’essai", assignments: "Affectation", settings: "Paramètres",
  milestones: "Jalon", risks: "Risque", issues: "Incident projet", meetings: "Réunion", projectDocuments: "Document projet",
  changeRequests: "Demande de changement", projectRoles: "Matrice RACI", comments: "Commentaire de tâche", dependencies: "Dépendance"
};

export function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function createStockProDemo() {
  const date = today();
  return {
    settings: { company: "Atelier de démonstration", currency: "DZD", notifications: "Oui" },
    categories: [{id: "cat-1", name: "Hydraulique"}, {id: "cat-2", name: "Électricité"}],
    sites: [{id: "site-1", code: "ESS-01", name: "Site d’essai Nord"}, {id: "site-2", code: "ESS-02", name: "Site d’essai Sud"}],
    warehouses: [{id: "wh-1", code: "MAG-01", name: "Magasin principal", site: "site-1"}, {id: "wh-2", code: "MAG-02", name: "Magasin atelier", site: "site-2"}],
    locations: [{id: "loc-1", warehouse: "wh-1", code: "A-01", name: "Rayonnage A"}, {id: "loc-2", warehouse: "wh-2", code: "B-01", name: "Rayonnage B"}],
    items: [
      {id: "item-1", code: "REF-1001", barcode: "100001", name: "Cartouche filtrante", category: "cat-1", unit: "pièce", min: 5, cost: 2200, price: 2800, status: "Actif"},
      {id: "item-2", code: "REF-1002", barcode: "100002", name: "Capteur de pression", category: "cat-2", unit: "pièce", min: 3, cost: 3900, price: 5100, status: "Actif"}
    ],
    suppliers: [{id: "supplier-1", name: "Équipements Démo", code: "FOU-01"}],
    customers: [{id: "customer-1", name: "Atelier partenaire Démo", code: "CLI-01"}],
    equipment: [], compatibility: [],
    movements: [
      {id: "mov-1", warehouse: "wh-1", item: "item-1", qty: 20, date, type: "Stock initial", reference: "INIT-01"},
      {id: "mov-2", warehouse: "wh-2", item: "item-2", qty: 2, date, type: "Stock initial", reference: "INIT-02"}
    ],
    projects: [{id: "project-1", code: "PR-01", name: "Révision de la pompe d’essai", due: date, status: "En cours"}],
    tasks: [{id: "task-1", project: "project-1", name: "Inspecter le filtre", due: date, status: "À faire"}],
    teams: [{id: "team-1", site: "site-1", name: "Maintenance d’essai"}],
    members: [{id: "member-1", name: "Magasinier fictif", role: "Magasinier", status: "Actif"}],
    assignments: [{id: "assignment-1", member: "member-1", team: "team-1", warehouse: "wh-1"}],
    lots: [], serials: [], requests: [], reservations: [], transfers: [], counts: [], purchases: [], sales: [],
    returns: [], quotes: [], repairs: [], expenses: [], payments: [], activity: [],
    milestones: [], risks: [], issues: [], meetings: [], projectDocuments: [], changeRequests: [], projectRoles: [], comments: [], dependencies: []
  };
}

const stockKey = (item, warehouse) => JSON.stringify([item, warehouse]);
export function stockBalances(state) {
  const positions = new Map();
  const positionFor = row => {
    const key = stockKey(row.item, row.warehouse);
    if (!positions.has(key)) positions.set(key, { item: row.item, warehouse: row.warehouse, onHand: 0, reserved: 0, available: 0 });
    return positions.get(key);
  };
  for (const row of state.movements) {
    const position = positionFor(row);
    position.onHand = round(position.onHand + row.qty);
  }
  for (const row of state.reservations) {
    if (row.status !== "Réservée") continue;
    const position = positionFor(row);
    position.reserved = round(position.reserved + row.qty);
  }
  for (const position of positions.values()) position.available = round(position.onHand - position.reserved);
  return positions;
}

export function balanceFor(state, item, warehouse) {
  return stockBalances(state).get(stockKey(item, warehouse)) || {onHand: 0, reserved: 0, available: 0};
}

export function documentTotal(doc) {
  return round(doc.lines.reduce((total, line) => total + line.qty * number(line.price), 0));
}

export function amountPaid(state, kind, id) {
  return round(state.payments.filter(row => row.documentType === kind && row.document === id)
    .reduce((total, row) => total + number(row.amount), 0));
}

export function transitionOptions(kind, row) {
  if (row.archived || (kind === "reservations" && row.request)) return [];
  const next = phases[kind]?.find(([status]) => status === row.status);
  const options = next ? [next[1]] : [];
  if (kind === "requests" && row.status === "En attente") options.push("Refuser");
  if (row.status === "Brouillon" || (kind === "transfers" && row.status === "Approuvé") ||
    (kind === "requests" && ["En attente", "Approuvée"].includes(row.status)) ||
    (kind === "reservations" && row.status === "Réservée" && !row.request)) options.push("Annuler");
  return options;
}

export function stockRequestLines(row) {
  return Array.isArray(row.lines) ? row.lines : [{item: row.item, qty: row.qty}];
}

const requireValue = (condition, message) => {
  if (!condition) throw new Error(message);
};
const requireRow = (state, key, id, message) => {
  const row = state[key]?.find(record => record.id === id);
  requireValue(row, message);
  return row;
};

const references = {
  category: "categories", site: "sites", item: "items", warehouse: "warehouses", location: "locations",
  equipment: "equipment", supplier: "suppliers", customer: "customers", destination: "warehouses",
  project: "projects", member: "members", team: "teams", assignee: "members", task: "tasks",
  predecessor: "tasks", successor: "tasks"
};

function validateFields(state, input) {
  for (const [field, value] of Object.entries(input)) {
    if (references[field] && value) requireRow(state, references[field], value, "La référence associée est introuvable.");
    if (positive.has(field)) requireValue(Number.isFinite(value) && value > 0, "Saisissez une quantité ou un montant positif.");
    if (["min", "cost", "price", "counted"].includes(field)) {
      requireValue(Number.isFinite(value) && value >= 0, "Saisissez une valeur supérieure ou égale à zéro.");
    }
  }
  if (input.location) {
    const location = requireRow(state, "locations", input.location, "Emplacement introuvable.");
    requireValue(location.warehouse === input.warehouse, "L’emplacement appartient à un autre magasin.");
  }
  if (input.item) requireValue(state.items.find(row => row.id === input.item)?.status !== "Archivé",
    "Cet article est archivé.");
}

function validateUnique(state, kind, input, id) {
  const keys = [
    ...(input.code ? ["code"] : []), ...(input.barcode ? ["barcode"] : []),
    ...(["lots", "serials"].includes(kind) && input.reference ? ["reference"] : [])
  ];
  for (const key of keys) {
    const sameRecord = row => row.id !== id && row[key] &&
      row[key].trim().toLocaleLowerCase() === input[key].trim().toLocaleLowerCase() &&
      (kind !== "locations" || row.warehouse === input.warehouse) &&
      (kind !== "lots" || (row.warehouse === input.warehouse && row.item === input.item));
    requireValue(!state[kind].some(sameRecord), "Ce code, numéro ou code-barres est déjà utilisé.");
  }
}

function writeMovements(state, lines, {type, reference, date, operationId}) {
  const positions = stockBalances(state);
  const movements = lines.map((line, index) => {
    const key = stockKey(line.item, line.warehouse);
    const current = positions.get(key) || {onHand: 0, reserved: 0};
    const onHand = round(current.onHand + line.qty);
    requireValue(onHand >= current.reserved, "Stock disponible insuffisant pour ce mouvement.");
    positions.set(key, {...current, onHand});
    return {
      ...line, id: operationId + "-" + index, type, reference, date
    };
  });
  return {...state, movements: [...movements, ...state.movements]};
}

function addReservation(state, input, id) {
  requireValue(balanceFor(state, input.item, input.warehouse).available >= input.qty, "Stock disponible insuffisant pour cette réservation.");
  return {...state, reservations: [{...input, id, status: "Réservée"}, ...state.reservations]};
}

function saveRecord(state, {kind, input, id, operationId}) {
  requireValue(Object.hasOwn(rowLabels, kind) && kind !== "settings", "Action inconnue.");
  validateFields(state, input);
  validateUnique(state, kind, input, id);
  const reference = input.reference || operationId.slice(0, 8).toUpperCase();
  if (kind === "movements") {
    const qty = input.type === "Sortie" ? -input.qty : input.qty;
    return writeMovements(state, [{item: input.item, warehouse: input.warehouse, qty}], { ...input, reference, operationId });
  }
  if (kind === "reservations") return addReservation(state, {...input, reference}, operationId);
  if (kind === "requests") {
    requireRow(state, "warehouses", input.warehouse, "Entrepôt introuvable.");
    input.lines = stockRequestLines(input);
    if (input.requiredDate) requireValue(input.requiredDate >= input.date, "La date de besoin doit suivre la date de demande.");
  }
  if (multiLine.has(kind) || kind === "requests") {
    requireValue(input.lines?.length, "Ajoutez au moins un article.");
    requireValue(new Set(input.lines.map(line => line.item)).size === input.lines.length, "Un même article apparaît plusieurs fois.");
    const balances = kind === "counts" ? stockBalances(state) : null;
    input.lines = input.lines.map(line => {
      validateFields(state, line);
      if (kind === "requests") {
        requireRow(state, "items", line.item, "Article introuvable.");
        requireValue(Number.isFinite(line.qty) && line.qty > 0, "Saisissez une quantité positive.");
      }
      return balances ? {...line, expected: balances.get(stockKey(line.item, input.warehouse))?.onHand || 0} : line;
    });
  }
  if (kind === "transfers") requireValue(input.warehouse !== input.destination, "Choisissez deux magasins différents.");
  if (kind === "tasks" && input.start) requireValue(input.start <= input.due, "L’échéance doit suivre la date de début.");
  if (kind === "dependencies") {
    requireValue(input.predecessor !== input.successor, "Sélectionnez deux tâches différentes.");
    const pair = state.tasks.filter(row => [input.predecessor, input.successor].includes(row.id));
    requireValue(pair.length === 2 && pair.every(row => row.project === input.project), "Les deux tâches doivent appartenir au projet choisi.");
    requireValue(!state.dependencies.some(row => row.predecessor === input.predecessor && row.successor === input.successor), "Cette dépendance existe déjà.");
    const pending = [input.successor], seen = new Set();
    while (pending.length) {
      const task = pending.pop();
      requireValue(task !== input.predecessor, "Cette dépendance créerait une boucle dans le planning.");
      if (seen.has(task)) continue;
      seen.add(task);
      pending.push(...state.dependencies.filter(row => row.predecessor === task).map(row => row.successor));
    }
  }
  if (kind === "payments") {
    const purchase = input.documentType === "purchases";
    requireValue(purchase || input.documentType === "sales", "Type de document invalide.");
    const document = requireRow(state, input.documentType, input.document, "Le document associé est introuvable.");
    requireValue(document.status === (purchase ? "Réceptionné" : "Facturée"), "Validez d’abord le document.");
    requireValue(input.amount <= round(documentTotal(document) - amountPaid(state, input.documentType, input.document)),
      "Le montant dépasse le solde du document.");
  }
  if (kind === "compatibility") {
    requireValue(!state.compatibility.some(row => row.id !== id && row.item === input.item && row.equipment === input.equipment),
      "Cette compatibilité existe déjà.");
  }
  const defaults = startStatus[kind] ? {status: startStatus[kind], reference} : {};
  if (id) {
    requireValue(editableMaster.has(kind), "Cet enregistrement ne peut plus être modifié.");
    const existing = requireRow(state, kind, id, "L’enregistrement est introuvable.");
    if (kind === "locations") requireValue(existing.warehouse === input.warehouse, "Créez un nouvel emplacement pour changer de magasin.");
    return {...state, [kind]: state[kind].map(row => row.id === id ? {...existing, ...input, id} : row)};
  }
  return {...state, [kind]: [{...input, ...defaults, id: operationId}, ...state[kind]]};
}

function setStatus(state, kind, id, status) {
  return {...state, [kind]: state[kind].map(row => row.id === id ? {...row, status} : row)};
}

function moveDocument(state, {kind, id, action, operationId, date}) {
  const row = requireRow(state, kind, id, "Document introuvable.");
  requireValue(transitionOptions(kind, row).includes(action), "Cette action a déjà été effectuée ou n’est pas disponible.");
  const status = action === "Annuler" ? "Annulé" : action === "Refuser" ? "Refusée" : phases[kind].find(([from]) => row.status === from)[2];
  let result = setStatus(state, kind, id, status);
  const move = lines => {
    result = writeMovements(result, lines, {type: rowLabels[kind] + " · " + action, reference: row.reference, date, operationId});
  };
  const forLines = (sign, warehouse = row.warehouse) => row.lines.map(line => ({item: line.item, warehouse, qty: sign * line.qty}));
  if (kind === "requests" && action === "Approuver") {
    result = stockRequestLines(row).reduce((next, {item, qty}, index) => addReservation(next,
      {item, warehouse: row.warehouse, qty, date, reference: row.reference, request: row.id}, operationId + "-" + index), result);
  }
  if (kind === "requests" && row.status === "Approuvée") {
    const reservations = result.reservations.filter(item => item.request === row.id && item.status === "Réservée");
    const lines = stockRequestLines(row);
    requireValue(reservations.length === lines.length && lines.every(line => reservations.some(reservation =>
      reservation.item === line.item && reservation.qty === line.qty && reservation.warehouse === row.warehouse)),
    "Les réservations de la demande sont incomplètes.");
    const ids = new Set(reservations.map(item => item.id));
    result = {...result, reservations: result.reservations.map(reservation => ids.has(reservation.id)
      ? {...reservation, status: status === "Annulé" ? "Annulé" : "Distribuée"} : reservation)};
    if (action === "Distribuer") move(lines.map(line => ({item: line.item, warehouse: row.warehouse, qty: -line.qty})));
  }
  if (kind === "reservations" && action === "Distribuer") move([{item: row.item, warehouse: row.warehouse, qty: -row.qty}]);
  if (kind === "transfers" && action === "Expédier") move(forLines(-1));
  if (kind === "transfers" && action === "Réceptionner") move(forLines(1, row.destination));
  if (kind === "purchases" && action === "Réceptionner") move(forLines(1));
  if (kind === "sales" && action === "Valider la vente") move(forLines(-1));
  if (kind === "returns" && action === "Valider le retour") {
    const originalKind = row.type === "Retour fournisseur" ? "purchases" : "sales";
    const original = requireRow(state, originalKind, row.document, "Document d’origine introuvable.");
    requireValue(original.status === (originalKind === "purchases" ? "Réceptionné" : "Facturée"), "Le document d’origine doit être validé.");
    requireValue(original.warehouse === row.warehouse, "Le retour doit concerner le magasin du document d’origine.");
    const quantity = original.lines.find(line => line.item === row.item)?.qty || 0;
    const returned = state.returns.filter(item => item.id !== row.id && item.document === row.document && item.item === row.item && item.status === "Validé")
      .reduce((sum, item) => sum + item.qty, 0);
    requireValue(row.qty <= round(quantity - returned), "La quantité dépasse le solde à retourner sur ce document.");
    move([{item: row.item, warehouse: row.warehouse, qty: row.type === "Retour fournisseur" ? -row.qty : row.qty}]);
  }
  if (kind === "counts" && action === "Valider le comptage") {
    const balances = stockBalances(state);
    const changes = row.lines.flatMap(line => {
      const current = balances.get(stockKey(line.item, row.warehouse))?.onHand || 0;
      requireValue(current === line.expected, "Le stock a changé depuis le comptage. Annulez ce brouillon et recommencez le comptage.");
      return line.counted === current ? [] : [{item: line.item, warehouse: row.warehouse, qty: round(line.counted - current)}];
    });
    move(changes);
  }
  return result;
}

export function applyDemoAction(state, action) {
  const {kind, operationId, date} = action;
  let next;
  if (action.type === "transition") next = moveDocument(state, action);
  else if (kind === "settings") next = {...state, settings: {...state.settings, ...action.input}};
  else next = saveRecord(state, {...action, input: {...action.input}});
  const event = {id: operationId, date, module: rowLabels[kind], action: action.action || (action.id ? "Modification" : "Enregistrement")};
  return {...next, activity: [event, ...state.activity].slice(0, 250)};
}

export function warehouseSummary(state) {
  const balances = [...stockBalances(state).values()];
  const totalByItem = new Map();
  let value = 0;
  for (const balance of balances) {
    const item = state.items.find(record => record.id === balance.item);
    totalByItem.set(balance.item, round((totalByItem.get(balance.item) || 0) + balance.available));
    value += balance.onHand * number(item?.cost);
  }
  const active = state.items.filter(item => item.status === "Actif");
  return {
    value: round(value), balances, active: active.length,
    alerts: active.filter(item => (totalByItem.get(item.id) || 0) < number(item.min))
      .map(item => ({...item, available: totalByItem.get(item.id) || 0})),
    pending: state.requests.filter(row => row.status === "En attente").length,
    inventory: state.counts.filter(row => row.status === "Brouillon").length,
    spending: round(state.expenses.reduce((sum, row) => sum + row.amount, 0)),
    receivable: round(state.sales.filter(row => row.status === "Facturée")
      .reduce((sum, row) => sum + documentTotal(row) - amountPaid(state, "sales", row.id), 0)),
    payable: round(state.purchases.filter(row => row.status === "Réceptionné")
      .reduce((sum, row) => sum + documentTotal(row) - amountPaid(state, "purchases", row.id), 0))
  };
}
