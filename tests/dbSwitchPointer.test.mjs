import test from "node:test";
import assert from "node:assert/strict";
import { createDbSwitch } from "../server/dbSwitch.js";

// Faux Neon (état complet) et faux Supabase (repère) pour vérifier quand Neon est interrogé.
function setup({ neonBase = "supabase", pointer = null, supabaseDown = false } = {}) {
  let t = 1_000_000_000_000;
  const neon = { calls: 0, row: { base: neonBase, statut: "normal", statut_depuis: null, change_le: null, journal: [] } };
  const neonDb = { raw: async sql => { neon.calls++; if (/SELECT \* FROM gmao_bascule\.etat/.test(sql)) return [neon.row];
    if (/^UPDATE gmao_bascule\.etat/.test(sql)) return [neon.row]; return []; } };
  const sb = { pointer, down: supabaseDown, writes: 0 };
  const supabaseRestFetch = async (path, method, opts) => {
    if (sb.down) throw new Error("down");
    if (method === "GET") return sb.pointer ? [sb.pointer] : [];
    sb.writes++;
    if (method === "POST") sb.pointer = { ...sb.pointer, ...opts.body };
    if (method === "PATCH" && sb.pointer?.base === "supabase") sb.pointer = { ...sb.pointer, ...opts.body };
    return null;
  };
  const sw = createDbSwitch({ neonDb, supabaseRestFetch, supabaseConfigured: true, production: true, now: () => t });
  return { sw, neon, sb, tick: ms => { t += ms; } };
}

test("repère Supabase confirmé : Neon n'est pas interrogé", async () => {
  const s = setup();
  assert.equal((await s.sw.current()).base, "supabase");      // pas de repère : Neon lu une fois, repère écrit
  const after = s.neon.calls;
  for (let i = 0; i < 60; i++) { s.tick(11_000); assert.equal((await s.sw.current()).base, "supabase"); } // 11 min d'activité
  assert.equal(s.neon.calls, after, "Neon réveillé alors que le repère est confirmé");
});

test("repère expiré (inactivité) : Neon relu une fois puis repère reconfirmé", async () => {
  const s = setup();
  await s.sw.current(); const base = s.neon.calls;
  s.tick(16 * 60_000);
  await s.sw.current();
  assert.equal(s.neon.calls, base + 1);
  s.tick(11_000); await s.sw.current();
  assert.equal(s.neon.calls, base + 1);
});

test("Supabase en panne : Neon décide ; au retour de Supabase, le repère passe sur Neon", async () => {
  const s = setup({ pointer: { base: "supabase", statut: "normal", confirme_jusqua: new Date(1_000_000_000_000 + 600_000).toISOString() } });
  assert.equal((await s.sw.current()).base, "supabase");
  s.sb.down = true; s.neon.row.base = "neon";                  // bascule faite pendant la panne
  s.tick(11_000); assert.equal((await s.sw.current()).base, "neon");
  s.sb.down = false;                                           // Supabase revient, repère encore « supabase » confirmé
  s.tick(11_000); assert.equal((await s.sw.current()).base, "neon", "l'instance revient à tort sur Supabase");
  await new Promise(r => setImmediate(r));
  assert.equal(s.sb.pointer.base, "neon");
});

test("repère sur Neon : utilisé sans lire Neon", async () => {
  const s = setup({ neonBase: "neon", pointer: { base: "neon", statut: "normal" } });
  assert.equal((await s.sw.current()).base, "neon");
  assert.equal(s.neon.calls, 0);
});
