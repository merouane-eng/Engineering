import test from "node:test";
import assert from "node:assert/strict";
import {trackRows} from "../server/stockExcel.js";
import {pageSlice,PER_PAGE} from "../client/src/stock/stockPaging.js";

test("catalogue : 20 pièces par page, cartes ou liste", () => {
  assert.equal(PER_PAGE.cartes, 20);
  assert.equal(PER_PAGE.liste, 20);
  const items = Array.from({length: 45}, (_, i) => i + 1);
  const p3 = pageSlice(items, 3, 20);
  assert.deepEqual([p3.pages, p3.page, p3.from, p3.to, p3.items.length], [3, 3, 41, 45, 5]);
  assert.equal(pageSlice(items, 99, 10).page, 5);
  assert.equal(pageSlice([], 1, 10).from, 0);
});

test("import : progression de 0 à la fin, sans compter les copies du tableau", () => {
  const seen = [];
  const rows = trackRows([{a: 1}, {a: 2}, {a: 3}], (done, total) => seen.push(done + "/" + total));
  assert.ok(Array.isArray(rows.map(r => r.a)));
  assert.equal(new Set(rows.flatMap(r => [r.a])).size, 3);
  assert.deepEqual(seen, []);
  for (const _ of rows);
  assert.deepEqual(seen, ["0/3", "1/3", "2/3", "3/3"]);
});
