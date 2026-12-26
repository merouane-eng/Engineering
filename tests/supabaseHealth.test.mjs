import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { blockingRisk, cpuBetween, parseMetrics, projectEgress } from "../client/src/controlCenter/supabaseHealthModel.js";
import { createEgressMeter, createMetricsReader } from "../server/supabaseHealth.js";

const GB = 1024 ** 3, plan = { name: "Free", database_bytes: 500 * 1024 ** 2, storage_bytes: GB, egress_bytes: 5 * GB };
const capacity = { database_bytes: 31 * 1024 ** 2, storage_bytes: 0 }, now = Date.parse("2026-12-31T12:00:00Z");
const sample = (idle, user) => `# HELP node_cpu_seconds_total x
node_cpu_seconds_total{cpu="0",mode="idle",service_type="db"} ${idle}
node_cpu_seconds_total{cpu="0",mode="user",service_type="db"} ${user}
node_cpu_seconds_total{cpu="0",mode="guest",service_type="db"} 999
node_cpu_seconds_total{cpu="1",mode="idle",service_type="db"} ${idle}
node_load1{service_type="db"} 0.5
node_memory_MemTotal_bytes{service_type="db"} 1e+09
node_memory_MemAvailable_bytes{service_type="db"} 4e+08`;

test("CPU et mémoire lus dans la Metrics API", () => {
  const a = parseMetrics(sample(100, 10)), b = parseMetrics(sample(130, 30));
  assert.equal(a.cores, 2);
  assert.equal(a.memory_used_bytes, 6e8);
  assert.equal(cpuBetween(a, b), 25);
  assert.equal(cpuBetween(a, a), null);
  assert.equal(cpuBetween(b, a), null);
  assert.equal(parseMetrics("<html>"), null);
});

test("risque : sans 24 h de mesure on ne conclut pas, ensuite le quota le plus tendu décide", () => {
  const young = { since: "2026-12-31T06:00:00Z", bytes_30d: 1e7, bytes_7d: 1e7 };
  assert.equal(projectEgress(young, now), null);
  assert.equal(blockingRisk({ capacity, egress: young, plan }, now).level, "unknown");
  const at = perDay => ({ since: "2026-12-29T12:00:00Z", bytes_30d: perDay * 2, bytes_7d: perDay * 2 });
  assert.equal(blockingRisk({ capacity, egress: at(0.01 * GB), plan }, now).level, "ok");
  const high = blockingRisk({ capacity, egress: at(0.2 * GB), plan }, now);
  assert.deepEqual([high.level, high.worst, high.percent, high.upgrade], ["bad", "egress", 120, true]);
  assert.equal(blockingRisk({ capacity: { ...capacity, database_bytes: 420 * 1024 ** 2 }, egress: young, plan }, now).worst, "database");
  assert.equal(blockingRisk({ capacity, egress: at(0.2 * GB), plan: { ...plan, name: "Pro" } }, now).upgrade, false);
});

test("la sortie compte les octets compressés reçus, y compris en parallèle, et garde le cumul si l'enregistrement échoue", async () => {
  const body = gzipSync("a".repeat(500000) + Math.random());
  const server = http.createServer((_q, res) => { res.setHeader("content-encoding", "gzip"); res.end(body); });
  await new Promise(done => server.listen(0, done));
  const origin = "http://localhost:" + server.address().port, saved = [];
  let fail = true;
  const meter = createEgressMeter({ origin, save: async value => { if (fail) throw new Error("x"); saved.push(value); } });
  meter.start();
  await Promise.all([1, 2, 3].map(async () => (await fetch(origin)).text()));
  await (await fetch(origin)).text();
  const { bytes, count } = meter.pending();
  assert.equal(count, 4);
  assert.ok(bytes >= body.length * 4 && bytes < body.length * 4 + 4000, String(bytes));
  await meter.flush(true);
  assert.deepEqual(meter.pending(), { bytes, count });
  fail = false;
  await meter.flush(true);
  assert.deepEqual(saved, [{ bytes, count }]);
  assert.equal(meter.flush(true), null);
  server.closeAllConnections(); server.close();
});

test("métriques : un relevé par minute, null si Supabase refuse", async () => {
  let calls = 0, clock = 0;
  const read = createMetricsReader({ url: "https://x", key: "k", now: () => clock, fetchImpl: async () => { calls++; return new Response(sample(1, 1), { status: calls === 1 ? 200 : 403 }); } });
  assert.equal((await read()).cores, 2);
  await read();
  assert.equal(calls, 1);
  clock = 60000;
  assert.equal(await read(), null);
});

test("les textes du panneau sont traduits", async () => {
  globalThis.localStorage = { getItem: () => "en" };
  const { translateValue } = await import("../client/src/i18nLookup.js");
  const source = readFileSync(new URL("../client/src/controlCenter/SupabaseHealthPanel.jsx", import.meta.url), "utf8");
  const texts = [...source.matchAll(/"([A-ZÉÀ][^"]*[a-zé].*?)"/g), ...source.matchAll(/>([A-ZÉ.][^<>{}=]{6,})</g), ...source.matchAll(/ \/> ([A-Z][^<>{}]+)</g)].map(m => m[1].trim());
  assert.ok(texts.length > 30);
  assert.deepEqual(texts.filter(text => text !== "Usage" && translateValue(text, "en") === text), []);
});
