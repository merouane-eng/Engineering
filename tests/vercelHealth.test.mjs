import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { VERCEL_PLAN, vercelUsage } from "../client/src/controlCenter/vercelHealthModel.js";
import { createUsageMeter, createVercelReader } from "../server/vercelHealth.js";

const now = Date.parse("2026-12-31T12:00:00Z");
const day = (jour, cpu_ms) => ({ jour, cpu_ms, appels: 10, memoire_mo_ms: 0, octets: 0 });

test("usage : pas d'avis avant 24 h, puis le rythme décide", () => {
  assert.equal(vercelUsage(null, now), null);
  assert.equal(vercelUsage({ since: null, days: [] }, now), null);
  const young = vercelUsage({ since: "2026-12-31T06:00:00Z", today: "2026-12-31", days: [day("2026-12-31", 60000)] }, now);
  assert.equal(young.level, "unknown");
  assert.equal(young.quotas[0].today, 60000);
  const at = minutes => vercelUsage({ since: "2026-12-29T12:00:00Z", today: "2026-12-31", days: [day("2026-12-30", minutes * 60000), day("2026-12-31", minutes * 60000)] }, now);
  assert.equal(at(3).level, "ok");
  const high = at(8); // 8 min par jour = 4 h sur 30 jours
  assert.deepEqual([high.level, high.worst, high.percent], ["bad", "cpu_ms", 100]);
  assert.equal(VERCEL_PLAN.cpu_ms / 30, 8 * 60000);
});

test("compteur : CPU, durée active sans double compte, octets ; rien n'est perdu si l'enregistrement échoue", async () => {
  let clock = 1000, cpu = 300000, fail = true;
  const saved = [], kept = [];
  const meter = createUsageMeter({ memoryMb: 2, now: () => clock, cpuUsage: () => ({ user: cpu, system: 0 }), keep: p => kept.push(p), save: async u => { if (fail) throw new Error("x"); saved.push(u); } });
  const request = () => { const res = new EventEmitter(); res.getHeader = () => "100"; let passed = 0; meter.middleware({ headers: { "content-length": "5" } }, res, () => passed++); assert.equal(passed, 1); return res; };
  cpu = 1000000; meter.start(); cpu += 300000; // le démarrage du serveur n'est pas compté
  const a = request(); clock += 50;
  const b = request(); clock += 50; a.emit("finish"); a.emit("close"); clock += 100; b.emit("close");
  await Promise.all(kept);
  cpu += 200000; fail = false;
  await meter.flush(true);
  assert.deepEqual(saved, [{ cpu_ms: 500, appels: 2, memoire_mo_ms: 400, octets: 210 }]);
  assert.equal(meter.flush(true), null);
  const c = request(); cpu += 10000; c.emit("close");
  assert.equal(saved.length, 1); // moins d'une minute après : attend le prochain envoi
  clock += 60000;
  await meter.flush();
  assert.deepEqual(saved[1], { cpu_ms: 10, appels: 1, memoire_mo_ms: 0, octets: 105 });
});

test("chiffres officiels : sans jeton aucun appel, avec jeton une lecture par minute, refus = null", async () => {
  const calls = [];
  assert.deepEqual(await createVercelReader({ token: "", teamId: "t", fetchImpl: () => assert.fail() })(), { configured: false });
  let status = 200, clock = now;
  const read = createVercelReader({ token: "k", teamId: "team_x", now: () => clock, fetchImpl: async (url, init) => { calls.push([url, init]);
    return new Response(JSON.stringify(init.method === "POST" ? { summary: [{ dimensions: {}, values: { cpu_ms: 314, appels: 1 } }] } : { deployments: [1, 2] }), { status }); } });
  assert.deepEqual(await read(), { configured: true, functions: { cpu_ms: 314, appels: 1 }, deployments_24h: 2 });
  await read();
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[0][1].body).timeRange.start, "2026-12-31T11:31:00Z");
  clock += 60000; status = 402;
  assert.deepEqual(await read(), { configured: true, functions: null, deployments_24h: null });
});

test("les textes du panneau Vercel sont traduits", async () => {
  globalThis.localStorage = { getItem: () => "en" };
  const { translateValue } = await import("../client/src/i18nLookup.js");
  const source = readFileSync(new URL("../client/src/controlCenter/VercelHealthPanel.jsx", import.meta.url), "utf8");
  const texts = [...source.matchAll(/"([A-ZÉÀ][^"]*[a-zé].*?)"/g), ...source.matchAll(/>([A-ZÉ.][^<>{}=]{6,})</g), ...source.matchAll(/ \/> ([A-Z][^<>{}]+)</g)].map(m => m[1].trim());
  assert.ok(texts.length > 30);
  assert.deepEqual(texts.filter(text => translateValue(text, "en") === text), []);
});

test("les fonctions de mesure sont autorisées côté serveur et ne vident pas le cache des calculs", () => {
  const server = readFileSync(new URL("../server/server.js", import.meta.url), "utf8");
  const allowed = new Set([...server.matchAll(/\["(rpc\/[a-z0-9_]+)", "POST"\]/g)].map(m => m[1]));
  const readOnly = new RegExp(server.match(/const readOnlyRpc=\(table,options\)=>\/(.+?)\/\.test\(table\)/)[1]);
  for (const name of ["rpc/engineering_usage_vercel_ajouter", "rpc/engineering_usage_vercel_lire"]) {
    assert.ok(server.includes('supabaseRequest("' + name + '"'));
    assert.ok(allowed.has(name));
    assert.ok(readOnly.test(name));
  }
});
