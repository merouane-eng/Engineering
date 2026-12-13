import test from "node:test";
import assert from "node:assert/strict";
import {computeAlerts,consumptionByPiece,totalsByPiece,stockErrorMessage,numero} from "../server/stock.js";
import {defaultPermission,resolvePermissions,permissionAllowed} from "../client/src/accessPolicy.js";

test("soldes : disponible = physique - réservé, cumulé sur les emplacements", () => {
  const t = totalsByPiece([
    { piece_id: 1, magasin_id: 1, emplacement_id: 0, qte_physique: 4, qte_reservee: 3 },
    { piece_id: 1, magasin_id: 1, emplacement_id: 7, qte_physique: 6, qte_reservee: 0 },
    { piece_id: 2, magasin_id: 1, emplacement_id: 0, qte_physique: 1, qte_reservee: 0 }
  ]);
  assert.deepEqual(t.get(1), { physique: 10, reservee: 3, disponible: 7 });
  assert.equal(t.get(2).disponible, 1);
});

test("alertes : rupture, sécurité, minimum, point de commande, criticité", () => {
  const pieces = [
    { id: 1, reference: "A", designation: "a", criticite: "Haute", stock_min: 2, stock_securite: 1, point_commande: 3 },
    { id: 2, reference: "B", designation: "b", criticite: "Basse", stock_min: 5, stock_securite: 4, point_commande: 6 },
    { id: 3, reference: "C", designation: "c", criticite: "Moyenne", stock_min: 1, stock_securite: 0, point_commande: 0 },
    { id: 4, reference: "D", designation: "d", criticite: "Haute", stock_min: 0, actif: false }
  ];
  const totals = new Map([[1, { physique: 2, reservee: 2, disponible: 0 }], [2, { physique: 3, reservee: 0, disponible: 3 }], [3, { physique: 9, reservee: 0, disponible: 9 }]]);
  const alerts = computeAlerts(pieces, totals, new Map());
  const codes = id => alerts.filter(a => a.piece_id === id).map(a => a.code).sort();
  assert.deepEqual(codes(1), ["rupture"]);
  assert.equal(alerts.find(a => a.piece_id === 1).niveau, 3);
  assert.equal(alerts.find(a => a.piece_id === 1).critique, true);
  assert.deepEqual(codes(2), ["minimum", "point_commande", "securite"]);
  assert.deepEqual(codes(3), []);
  assert.deepEqual(codes(4), [], "pièce inactive ignorée");
  assert.equal(alerts[0].piece_id, 1, "rupture critique en premier");
});

test("consommation inhabituelle : 30 j comparés à la moyenne des 6 mois précédents", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  const ago = d => new Date(now.getTime() - d * 864e5).toISOString();
  const moves = [
    { piece_id: 1, type: "CONSO_WO", quantite: -6, cree_le: ago(3) },
    { piece_id: 1, type: "CONSO_PM", quantite: -6, cree_le: ago(90) },
    { piece_id: 1, type: "ENTREE", quantite: 50, cree_le: ago(2) },
    { piece_id: 1, type: "RESERVATION", quantite: 0, cree_le: ago(2) }
  ];
  const c = consumptionByPiece(moves, now);
  assert.equal(c.get(1).last30, 6);
  assert.equal(c.get(1).avgMonth, 1);
  const alerts = computeAlerts([{ id: 1, reference: "A", designation: "a", criticite: "Moyenne" }], new Map([[1, { physique: 50, reservee: 0, disponible: 50 }]]), c);
  assert.deepEqual(alerts.map(a => a.code), ["consommation"]);
  // Aucune alerte sans historique antérieur : on n'invente pas de tendance.
  const fresh = consumptionByPiece([{ piece_id: 2, type: "CONSO_WO", quantite: -9, cree_le: ago(1) }], now);
  assert.equal(computeAlerts([{ id: 2, reference: "B", designation: "b" }], new Map([[2, { physique: 5, reservee: 0, disponible: 5 }]]), fresh).length, 0);
});

test("message d'erreur de stock insuffisant lisible", () => {
  const msg = stockErrorMessage("stock_insuffisant:4:2:1.5", new Map([[4, { reference: "BRG-01", designation: "Roulement" }]]), new Map([[2, { code: "MAG-A" }]]));
  assert.match(msg, /BRG-01/);
  assert.match(msg, /MAG-A/);
  assert.match(msg, /1\.5/);
  assert.match(stockErrorMessage("transition_refusee"), /déjà été faite/);
  assert.equal(stockErrorMessage("autre"), null);
  assert.match(numero("DEM"), /^DEM-\d{6}-[0-9A-F]{4}$/);
});

test("droits Stock par défaut", () => {
  const tech = { role: "technicien", fonction: "Technicien" };
  const sup = { role: "superviseur", fonction: "Superviseur" };
  const admin = { role: "admin" };
  assert.equal(defaultPermission(tech, "stock", "view"), true);
  assert.equal(defaultPermission(tech, "stock", "create"), true, "un technicien peut demander des pièces");
  assert.equal(defaultPermission(tech, "stock", "edit"), false);
  assert.equal(defaultPermission(tech, "stock_mouvements", "create"), false);
  assert.equal(defaultPermission(sup, "stock_mouvements", "edit"), true);
  assert.equal(defaultPermission(sup, "stock_transferts", "edit"), true);
  assert.equal(defaultPermission(sup, "stock_magasins", "create"), false, "création de magasin réservée à l'admin par défaut");
  assert.equal(defaultPermission(sup, "stock_inventaire", "edit"), false, "validation des ajustements réservée à l'admin par défaut");
  assert.equal(defaultPermission(admin, "stock_magasins", "create"), true);
  // Délégation par l'administrateur (règle par personne).
  const perms = resolvePermissions({ ...sup, id: "p1" }, [{ scope: "personne", subject: "p1", rules: { stock_inventaire: { edit: true } } }]);
  assert.equal(perms.stock_inventaire.edit, true);
  assert.equal(permissionAllowed({ ...tech, permissions: { stock: { view: false } } }, "stock", "create"), false, "masquer le module bloque les actions");
});
