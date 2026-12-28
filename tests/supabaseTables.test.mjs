import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../server/server.js",import.meta.url),"utf8");
const block=(start,end)=>{const from=source.indexOf(start);assert.notEqual(from,-1,start);return source.slice(from,source.indexOf(end,from));};
const REMOVED=["pieces_rechange","pieces_machines","pieces_utilisees"];

test("les anciennes tables de pièces ne sont plus demandées à Supabase",()=>{
  const blocks=[block("const remoteResources","]);"),block("const SUPABASE_TABLES","};"),block("const remoteTables","};")];
  for(const text of blocks)for(const table of REMOVED)assert.ok(!text.includes(`"${table}"`),table);
});

test("chaque table contrôlée est autorisée en lecture et n'est contrôlée qu'une fois",()=>{
  const resources=block("const remoteResources","]);");
  const checked=[...block("const SUPABASE_TABLES","};").matchAll(/: "(\w+)"/g)].map(m=>m[1]);
  const extra=[...block("const tableNames=[","];").matchAll(/"(\w+)"/g)].map(m=>m[1]);
  assert.ok(checked.includes("pieces")&&checked.includes("pieces_historique"));
  for(const table of [...checked,...extra])assert.match(resources,new RegExp(`\\["${table}", "GET`),table);
  assert.equal(new Set([...checked,...extra]).size,checked.length+extra.length);
});
