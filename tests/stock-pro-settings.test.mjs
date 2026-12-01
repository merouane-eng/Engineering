import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_STOCK_BRANDING,
  DEFAULT_STOCK_COUNTRY,
  readStockSettings,
  saveStockSettings
} from "../client/src/stockProSettings.js";

const key = userId => "engineering.stock-pro.settings.v1:" + userId;
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6iQAAAAASUVORK5CYII=";

function withStorage(run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map();
  const storage = {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value)
  };
  Object.defineProperty(globalThis, "localStorage", {configurable: true, value: storage});
  try {
    return run(storage, values);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
}

test("Initialise les paramètres et reprend les préférences d’essai existantes", () => withStorage(() => {
  const initial = readStockSettings("admin", {company: "Atelier de démonstration", currency: "DZD", notifications: "Oui"});
  assert.equal(initial.company.name, "Engineering");
  assert.equal(initial.company.country, DEFAULT_STOCK_COUNTRY);
  assert.equal(initial.company.currency, "DZD");
  assert.deepEqual(initial.branding, DEFAULT_STOCK_BRANDING);
  assert.deepEqual(initial.notifications, {dashboard: true, sound: true, desktop: false});

  const legacy = readStockSettings("admin", {company: " Atelier maintenance ", currency: "EUR", notifications: "Non"});
  assert.equal(legacy.company.name, "Atelier maintenance");
  assert.equal(legacy.company.currency, "EUR");
  assert.equal(legacy.notifications.dashboard, false);
}));

test("Sauvegarde les valeurs normalisées pour le seul compte sélectionné", () => withStorage((_storage, values) => {
  const input = readStockSettings("admin");
  Object.assign(input.company, {name: " Société A ", legalName: "x".repeat(250), email: " contact@example.com ", currency: "USD"});
  Object.assign(input.branding, {displayName: " Atelier du nord ", primary: "#a1b2c3", logo: png});
  input.notifications.desktop = true;
  const saved = saveStockSettings("admin", input);
  assert.equal(saved.company.name, "Société A");
  assert.equal(saved.company.legalName.length, 160);
  assert.equal(saved.company.email, "contact@example.com");
  assert.equal(saved.company.currency, "USD");
  assert.equal(saved.branding.displayName, "Atelier du nord");
  assert.equal(saved.branding.primary, "#A1B2C3");
  assert.equal(saved.branding.logo, png);
  assert.deepEqual(readStockSettings("admin"), saved);
  assert.equal(readStockSettings("another-account").company.name, "Engineering");
  assert.equal(values.size, 1);
}));

test("Ignore les valeurs illisibles ou mal formées à la lecture", () => withStorage((storage) => {
  storage.setItem(key("admin"), "{invalid json");
  assert.equal(readStockSettings("admin").company.name, "Engineering");
  storage.setItem(key("admin"), JSON.stringify({
    company: {name: "Mon atelier", currency: "JPY", email: "email invalide"},
    branding: {primary: "rgba(1,2,3,0.5)", logo: "data:image/svg+xml;base64,AAAA"},
    notifications: {sound: false, dashboard: "Non"}
  }));
  const settings = readStockSettings("admin");
  assert.equal(settings.company.name, "Mon atelier");
  assert.equal(settings.company.currency, "DZD");
  assert.equal(settings.company.email, "");
  assert.equal(settings.branding.primary, DEFAULT_STOCK_BRANDING.primary);
  assert.equal(settings.branding.logo, "");
  assert.deepEqual(settings.notifications, {dashboard: true, sound: false, desktop: false});
  assert.equal(readStockSettings("").company.country, "Algérie");
}));

test("Valide le nom, les coordonnées, les couleurs et les images avant la sauvegarde", () => withStorage((_storage, values) => {
  const input = readStockSettings("admin");
  assert.throws(() => saveStockSettings("admin", {...input, company: {...input.company, name: "   "}}), /nom commercial/);
  assert.throws(() => saveStockSettings("admin", {...input, company: {...input.company, email: "abc"}}), /adresse e-mail valide/);
  assert.throws(() => saveStockSettings("admin", {...input, company: {...input.company, currency: "CAD"}}), /devise/);
  assert.throws(() => saveStockSettings("admin", {...input, branding: {...input.branding, secondary: "#123"}}), /#RRGGBB/);
  assert.throws(() => saveStockSettings("admin", {...input, branding: {...input.branding, logo: "https://example.com/logo.png"}}), /logo.*valide/);
  assert.throws(() => saveStockSettings("admin", {...input, branding: {...input.branding, logo: "data:image/png;base64,AAAA"}}), /logo.*valide/);
  assert.throws(() => saveStockSettings("admin", {...input, branding: {...input.branding, logo: "data:image/png;base64," + "A".repeat(2_796_208)}}), /2 Mo/);
  assert.equal(values.size, 0);
}));

test("Signale un stockage indisponible ou plein sans accepter la sauvegarde", () => withStorage((storage) => {
  const settings = readStockSettings("admin");
  assert.throws(() => saveStockSettings("", settings), /Connectez-vous/);
  storage.getItem = () => { throw new Error("storage blocked"); };
  assert.equal(readStockSettings("admin").company.name, "Engineering");
  storage.setItem = () => { throw new Error("storage blocked"); };
  assert.throws(() => saveStockSettings("admin", settings), /n’a pas pu enregistrer/);
  storage.setItem = () => { throw Object.assign(new Error("storage quota"), {name: "QuotaExceededError"}); };
  assert.throws(() => saveStockSettings("admin", settings), /manque d’espace/);
}));
