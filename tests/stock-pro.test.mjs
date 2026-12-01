import test from "node:test";
import assert from "node:assert/strict";
import { applyDemoAction, balanceFor, createStockProDemo, transitionOptions } from "../client/src/stockProModel.js";
import { supportsStockProTest } from "../client/src/stockProAvailability.js";
import { navigation } from "../client/src/stockProPages.js";
import { readStockEquipmentLink, removeStockEquipmentLink, stockEquipmentId, stockEquipmentUrl } from "../client/src/stockEquipmentLink.js";

function demo() {
  let state = createStockProDemo();
  state.equipment = [{id: "41", name: "Machine de test", code: "M-41"}];
  let counter = 0;
  const date = "2026-11-30";
  const change = action => {
    const operationId = "test-op-" + ++counter;
    state = applyDemoAction(state, {...action, date, operationId});
    return operationId;
  };
  return {
    save: (kind, input) => change({type: "save", kind, input}),
    move: (kind, id, action) => change({type: "transition", kind, id, action}),
    balance: warehouse => balanceFor(state, "item-1", warehouse),
    rows: kind => state[kind]
  };
}
const source = {warehouse: "wh-1", item: "item-1"};

test("Une demande multiligne est réservée intégralement ou refusée faute de disponible", () => {
  const flow = demo();
  const id = flow.save("requests", {warehouse: "wh-1", equipment: "41", lines: [
    {item: "item-1", qty: 4}, {item: "item-2", qty: 3}
  ]});
  assert.throws(() => flow.move("requests", id, "Approuver"), /insuffisant/);
  assert.equal(flow.rows("reservations").length, 0);
  assert.equal(flow.rows("requests")[0].status, "En attente");
  flow.save("movements", {warehouse: "wh-1", item: "item-2", qty: 5, type: "Entrée"});
  flow.move("requests", id, "Approuver");
  assert.equal(flow.rows("reservations").length, 2);
  flow.move("requests", id, "Distribuer");
  assert.equal(flow.balance("wh-1").onHand, 16);
  assert.equal(flow.rows("movements").filter(row => row.type.includes("Distribuer")).length, 2);
  assert.equal(flow.rows("reservations").every(row => row.status === "Distribuée"), true);
});

test("Le menu correspond aux modules visibles pour un administrateur Gestion Stock Pro", () => {
  assert.deepEqual(navigation.flatMap(([, screens]) => screens.map(([id]) => id)).sort(), [
    "dashboard", "projects", "items", "mobile", "categories", "requests", "equipment", "movements", "warehouses",
    "locations", "map", "control", "transfers", "counts", "reports", "members", "organization", "settings"
  ].sort());
});

test("Le lien QR cible un identifiant machine stable et son retrait préserve les autres paramètres", () => {
  const url = stockEquipmentUrl("https://engineering-apk-test-essais.vercel.app", "41");
  assert.equal(url, "https://engineering-apk-test-essais.vercel.app/?stock-equipment=41");
  assert.equal(readStockEquipmentLink(url), "41");
  assert.equal(readStockEquipmentLink("M-41"), "");
  assert.equal(stockEquipmentId("41&select=*"), "");
  assert.equal(stockEquipmentId("9223372036854775808"), "");
  assert.equal(removeStockEquipmentLink(url + "&keep=1"), "https://engineering-apk-test-essais.vercel.app/?keep=1");
});

test("Le mode d’essai est réservé aux adresses TEST et locales", () => {
  assert.equal(supportsStockProTest("engineering-apk-test-essais.vercel.app"), true);
  assert.equal(supportsStockProTest("engineering-apk-test-abc-merouane4.vercel.app"), true);
  assert.equal(supportsStockProTest("engineering-1rb3.vercel.app"), false);
  assert.equal(supportsStockProTest("engineering-apk-test-essais.vercel.app.example.org"), false);
});

test("Une demande approuvée réserve le stock, puis la distribution écrit une seule sortie", () => {
  const flow = demo();
  const id = flow.save("requests", {...source, qty: 12, equipment: "41"});
  flow.move("requests", id, "Approuver");
  assert.deepEqual(transitionOptions("reservations", flow.rows("reservations")[0]), []);
  assert.equal(flow.balance("wh-1").available, 8);
  assert.throws(() => flow.save("movements", {...source, qty: 9, type: "Sortie"}), /insuffisant/);
  flow.move("requests", id, "Distribuer");
  assert.equal(flow.balance("wh-1").onHand, 8);
  assert.equal(flow.balance("wh-1").reserved, 0);
  assert.throws(() => flow.move("requests", id, "Distribuer"), /déjà/);
});

test("Annuler une demande approuvée libère sa réservation et préserve le stock physique", () => {
  const flow = demo();
  const id = flow.save("requests", {...source, qty: 12, equipment: "41"});
  flow.move("requests", id, "Approuver");
  flow.move("requests", id, "Annuler");
  assert.deepEqual(flow.balance("wh-1"), {item: "item-1", warehouse: "wh-1", onHand: 20, reserved: 0, available: 20});
  assert.equal(flow.rows("reservations")[0].status, "Annulé");
});

test("Un transfert sort à l’expédition et entre uniquement à la réception", () => {
  const flow = demo();
  const id = flow.save("transfers", {warehouse: "wh-1", destination: "wh-2", lines: [{item: "item-1", qty: 3}]});
  flow.move("transfers", id, "Approuver");
  flow.move("transfers", id, "Expédier");
  assert.equal(flow.balance("wh-1").onHand, 17);
  assert.equal(flow.balance("wh-2").onHand, 0);
  flow.move("transfers", id, "Réceptionner");
  assert.equal(flow.balance("wh-2").onHand, 3);
  assert.throws(() => flow.move("transfers", id, "Réceptionner"), /déjà/);
});

test("Une vente à plusieurs articles reste entière si une ligne dépasse le disponible", () => {
  const flow = demo();
  const id = flow.save("sales", {warehouse: "wh-1", customer: "customer-1", lines: [
    {item: "item-1", qty: 2, price: 100}, {item: "item-2", qty: 3, price: 200}
  ]});
  assert.throws(() => flow.move("sales", id, "Valider la vente"), /insuffisant/);
  assert.equal(flow.balance("wh-1").onHand, 20);
  assert.equal(flow.rows("sales")[0].status, "Brouillon");
});

test("Un inventaire ancien est refusé si le stock a changé entre comptage et validation", () => {
  const flow = demo();
  const id = flow.save("counts", {warehouse: "wh-1", lines: [{item: "item-1", counted: 15}]});
  assert.equal(flow.rows("counts")[0].lines[0].expected, 20);
  flow.save("movements", {...source, qty: 2, type: "Entrée"});
  assert.throws(() => flow.move("counts", id, "Valider le comptage"), /a changé/);
  assert.equal(flow.balance("wh-1").onHand, 22);
  assert.equal(flow.rows("counts")[0].status, "Brouillon");
});

test("Les paiements et les retours sont plafonnés par leur document d’origine", () => {
  const flow = demo();
  const id = flow.save("purchases", {warehouse: "wh-1", supplier: "supplier-1", lines: [{item: "item-1", qty: 2, price: 100}]});
  flow.move("purchases", id, "Réceptionner");
  flow.save("payments", {documentType: "purchases", document: id, amount: 120});
  assert.throws(() => flow.save("payments", {documentType: "purchases", document: id, amount: 81}), /solde/);
  const returnOne = flow.save("returns", {...source, type: "Retour fournisseur", document: id, qty: 1});
  flow.move("returns", returnOne, "Valider le retour");
  assert.equal(flow.balance("wh-1").onHand, 21);
  const returnTwo = flow.save("returns", {...source, type: "Retour fournisseur", document: id, qty: 2});
  assert.throws(() => flow.move("returns", returnTwo, "Valider le retour"), /solde à retourner/);
});

test("Les dépendances refusent les cycles entre tâches", () => {
  const flow = demo();
  const first = "task-1";
  const second = flow.save("tasks", {name: "Réparer", project: "project-1"});
  const third = flow.save("tasks", {name: "Contrôler", project: "project-1"});
  flow.save("dependencies", {project: "project-1", predecessor: first, successor: second});
  flow.save("dependencies", {project: "project-1", predecessor: second, successor: third});
  assert.throws(() => flow.save("dependencies", {project: "project-1", predecessor: third, successor: first}), /boucle/);
});
