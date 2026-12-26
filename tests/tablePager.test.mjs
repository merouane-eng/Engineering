import test from "node:test";
import assert from "node:assert/strict";
import { PAGE_SIZE, pageOf, pageNumbers, toggleRows } from "../client/src/table/paging.js";

const rows = n => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

test("tableaux : 20 lignes par page, aucune ligne perdue ni répétée", () => {
  assert.equal(PAGE_SIZE, 20);
  const list = rows(1100), seen = [];
  for (let p = 1; p <= pageOf(list).pages; p++) seen.push(...pageOf(list, p).visible);
  assert.equal(pageOf(list).pages, 55);
  assert.deepEqual(seen, list);
  const last = pageOf(rows(45), 3);
  assert.deepEqual([last.from, last.to, last.visible.length], [41, 45, 5]);
});

test("page hors limites, liste vide ou absente", () => {
  assert.equal(pageOf(rows(41), 9).page, 3);
  assert.equal(pageOf(rows(20)).pages, 1);
  assert.deepEqual([pageOf([]).from, pageOf([]).to, pageOf(undefined).pages], [0, 0, 1]);
});

test("numéros de page : début, fin et voisines", () => {
  assert.deepEqual(pageNumbers(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageNumbers(1, 55), [1, 2, 0, 55]);
  assert.deepEqual(pageNumbers(4, 55), [1, 2, 3, 4, 5, 0, 55]);
  assert.deepEqual(pageNumbers(30, 55), [1, 0, 29, 30, 31, 0, 55]);
  assert.deepEqual(pageNumbers(55, 55), [1, 0, 54, 55]);
});

test("cocher une page garde la sélection des autres pages", () => {
  const list = rows(45), one = toggleRows(new Set(), pageOf(list, 1).visible, true);
  const both = toggleRows(one, pageOf(list, 2).visible, true);
  assert.equal(both.size, 40);
  assert.deepEqual([...toggleRows(both, pageOf(list, 1).visible, false)], pageOf(list, 2).visible.map(r => r.id));
});
