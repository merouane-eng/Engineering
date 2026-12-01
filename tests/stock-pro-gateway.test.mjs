import assert from "node:assert/strict";
import { test } from "node:test";
import { get } from "node:http";
import express from "express";
import { createStockProGateway } from "../server/stockProGateway.js";

test("Stock Pro uses an active Engineering admin and only forwards reads to its schema", async () => {
  const adminId = "11111111-1111-4111-8111-111111111111";
  const token = "a".repeat(64);
  const forwarded = [];
  const app = express();
  app.use(express.json());
  app.use("/api/stock-pro", createStockProGateway((req, res, next) => {
    const role = req.get("Authorization");
    if (!role) return res.sendStatus(401);
    req.user = {role, supabase_id: adminId, nom: "Test"};
    next();
  }, (_req, _res, next) => next(), {
    supabaseUrl: "https://ceetfduiikmnbahpmxbp.supabase.co",
    token,
    key: "sb_publishable_fixture",
    request: async (url, options) => {
      forwarded.push({url, options});
      return url.endsWith("start_engineering_session")
        ? new Response(null, {status: 204})
        : Response.json([{id: "project-1"}]);
    }
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try {
    const base = "http://127.0.0.1:" + server.address().port + "/api/stock-pro";
    assert.equal((await fetch(base + "/session")).status, 401);
    assert.equal((await fetch(base + "/session", {headers: {Authorization: "technicien"}})).status, 403);
    const headers = {Authorization: "admin", "X-Engineering-Stock-Actor": "forged", "X-Engineering-Stock-Token": "forged"};
    const productionStatus = await new Promise((resolve, reject) => {
      get(base + "/data/projects", {headers: {...headers, Host: "engineering-1rb3.vercel.app"}}, response => {
        response.resume();
        resolve(response.statusCode);
      }).on("error", reject);
    });
    assert.equal(productionStatus, 404);
    assert.equal((await fetch(base + "/data/effectif", {headers})).status, 404);
    assert.equal((await fetch(base + "/data/projects", {method: "DELETE", headers})).status, 405);
    assert.equal((await fetch(base + "/data/rpc/approve_stock_transfer", {method: "POST", headers})).status, 405);
    assert.equal(forwarded.length, 0);
    const session = await fetch(base + "/session", {headers});
    assert.deepEqual(await session.json(), {id: adminId, name: "Test"});
    const projects = await fetch(base + "/data/projects?select=id", {headers});
    assert.equal(projects.status, 200);
    assert.equal(projects.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual(await projects.json(), [{id: "project-1"}]);
    assert.equal(forwarded.length, 2);
    assert.equal(forwarded[1].url, "https://ceetfduiikmnbahpmxbp.supabase.co/rest/v1/projects?select=id");
    assert.deepEqual(forwarded[1].options.headers, {
      apikey: "sb_publishable_fixture",
      "Accept-Profile": "stock_pro",
      "Content-Profile": "stock_pro",
      "X-Engineering-Stock-Actor": adminId,
      "X-Engineering-Stock-Token": token,
      "Content-Type": "application/json"
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
