import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import bcrypt from "bcryptjs";

const adminId = "11111111-1111-4111-8111-111111111111";
const technicianId = "22222222-2222-4222-8222-222222222222";
const key = "sb_secret_test_fixture";
const password = "only-a-test-password";
const password_hash = bcrypt.hashSync(password, 4);
const accounts = [
  { id: adminId, username: "test-admin", role: "admin", actif: true, password_hash },
  { id: technicianId, username: "test-tech", role: "technicien", service: "Maintenance", actif: true, password_hash },
  { id: "33333333-3333-4333-8333-333333333333", username: "test-inactive", role: "technicien", actif: false, password_hash }
];

test("la restauration utilise la clé serveur et préserve la confidentialité Effectif", async () => {
  const calls = [];
  const upstream = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    // Mesure de consommation Vercel : envoi technique, sans lecture de données.
    if (url.pathname.endsWith("/rpc/engineering_usage_vercel_ajouter")) return void res.end();
    calls.push({ path: url.pathname, key: req.headers.apikey, auth: req.headers.authorization });
    let rows = [];
    if (url.pathname.endsWith("/effectif")) {
      const username = url.searchParams.get("username")?.slice("ilike.".length);
      const id = url.searchParams.get("id")?.split(".").at(-1);
      rows = accounts.filter(account =>
        (!username || (username.startsWith("%") && username.endsWith("%") ? account.username.toLowerCase().includes(username.slice(1,-1).toLowerCase()) : username.endsWith("%") ? account.username.startsWith(username.slice(0,-1)) : account.username === username)) &&
        (!id || account.id === id) &&
        (url.searchParams.get("actif") !== "eq.true" || account.actif));
      if (url.searchParams.get("select") === "username") {
        assert.equal(url.searchParams.get("limit"), "5");
        rows = rows.map(({username}) => ({username}));
      }
    }
    if (url.pathname.endsWith("/effectif_unites")) rows = [{ effectif_id: technicianId, unite: "U1" }];
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(rows));
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  Object.assign(process.env, {
    VERCEL: "1",
    SUPABASE_URL: "http://127.0.0.1:" + upstream.address().port,
    SUPABASE_ANON_KEY: "sb_publishable_test_fixture",
    ENGINEERING_DB_SERVER_KEY: key,
    SESSION_SECRET: "independent-test-signing-secret-not-for-deployment"
  });
  const servers = [upstream];
  try {
    const { app } = await import("../server/server.js?test=server-key");
    const server = app.listen(0, "127.0.0.1");
    servers.push(server);
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const request = (path, init) => fetch(origin + path, init);
    const login = async username => (await request("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    })).json();
    const countBeforeSearch = calls.length;
    for (const query of ["", "?prefix=%25", "?prefix=te&prefix=xx", "?prefix=a%20b", "?prefix=te"]) {
      assert.deepEqual(await (await request("/api/auth/usernames" + query)).json(), []);
    }
    assert.equal(calls.length, countBeforeSearch);
    const suggestion = await request("/api/auth/usernames?prefix=TES");
    assert.equal(suggestion.headers.get("cache-control"), "no-store");
    assert.deepEqual(await suggestion.json(), ["test-admin","test-tech"]);
    assert.deepEqual(await (await request("/api/auth/usernames?prefix=tech")).json(), ["test-tech"]);
    assert.equal((await request("/api/modules/effectif")).status, 401);
    const admin = await login("test-admin");
    const technician = await login("test-tech");
    assert.ok(admin.token);
    assert.ok(technician.token);
    assert.equal(admin.user.password_hash, undefined);
    assert.equal(technician.user.password_hash, undefined);
    const as = session => ({ headers: { Authorization: "Bearer " + session.token } });
    const effectif = await request("/api/modules/effectif", as(admin));
    assert.equal(effectif.status, 200);
    assert.equal(JSON.stringify(await effectif.json()).includes(password_hash), false);
    assert.equal((await request("/api/modules/effectif", as(technician))).status, 403);
    for (const session of [admin, technician]) {
      assert.equal((await request("/api/modules/pm", as(session))).status, 200);
    }
    assert.ok(calls.some(call => call.path.endsWith("/pm_programmees")));
    assert.ok(calls.every(call => call.key === key && call.auth === undefined));

    delete process.env.ENGINEERING_DB_SERVER_KEY;
    const legacyKey = ["header", Buffer.from(JSON.stringify({role:"service_role"})).toString("base64url"), "signature"].join(".");
    process.env.ENGINEERING_DB_SERVICE_ROLE_KEY = legacyKey;
    const { app: legacyApp } = await import("../server/server.js?test=legacy-server-key");
    const legacy = legacyApp.listen(0, "127.0.0.1");
    servers.push(legacy);
    await once(legacy, "listening");
    const legacyOrigin = "http://127.0.0.1:" + legacy.address().port;
    const legacyLogin = await fetch(legacyOrigin + "/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "test-admin", password })
    });
    assert.equal(legacyLogin.status, 200);
    assert.ok((await legacyLogin.json()).token);
    assert.equal(calls.at(-1).key, legacyKey);
    assert.equal(calls.at(-1).auth, "Bearer " + legacyKey);

    process.env.ENGINEERING_DB_SERVICE_ROLE_KEY = ["header",
      Buffer.from(JSON.stringify({role:"anon"})).toString("base64url"), "signature"].join(".");
    const { app: appWithoutKey } = await import("../server/server.js?test=with-anon-credential");
    const unconfigured = appWithoutKey.listen(0, "127.0.0.1");
    servers.push(unconfigured);
    await once(unconfigured, "listening");
    const count = calls.length;
    const result = await fetch("http://127.0.0.1:" + unconfigured.address().port + "/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "test-admin", password })
    });
    assert.equal(result.status, 503);
    assert.equal(calls.length, count);
  } finally {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
  }
});
