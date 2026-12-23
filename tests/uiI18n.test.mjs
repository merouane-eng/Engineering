import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const store = { engineering_language: "en" };
globalThis.localStorage = { getItem: key => store[key] ?? null };
const { translateValue, translateText } = await import("../client/src/i18nLookup.js");
const en = text => translateValue(text, "en");

const root = new URL("../client/src", import.meta.url).pathname;
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : /\.jsx$/.test(name) ? [path] : [];
});
const files = walk(root);

test("les libellés fixes des écrans ont une traduction anglaise", () => {
  // Texte entre deux balises et attributs visibles, avec une lettre accentuée ou un mot-outil français.
  const french = /[àâçèêëîïôûùœéÉÀ]|(^|\s)(le|la|les|des|du|une|pour|avec|sans|dans|aucun|aucune)(\s|$)/i;
  const missing = [];
  // Gestion de projets : dictionnaire à part, vérifié par projectI18n.test.mjs. « Français » : nom de la langue.
  for (const file of files.filter(path => !path.includes("/projects/"))) {
    const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const found = [
      ...source.matchAll(/<(?:b|strong|span|small|label|h[1-6]|p|button|th|option)(?: [a-zA-Z]+="[^"]*")*>([^<>{}]+)<\//g),
      ...source.matchAll(/\b(?:placeholder|title|aria-label|label|alt)="([^"{}]+)"/g)
    ];
    for (const match of found) {
      const text = match[1].replace(/\s+/g, " ").trim();
      if (text !== "Français" && french.test(text) && en(text) === text) missing.push(file.slice(root.length + 1) + " : " + text);
    }
  }
  assert.deepEqual(missing, []);
});

test("une phrase n'est jamais à moitié traduite", () => {
  assert.equal(en("Supprimer les notifications lues"), "Delete read notifications");
  assert.equal(en("Supprimer P-001"), "Delete P-001");
  assert.equal(en("6 en retard · jusqu’à fin du mois"), "6 overdue · until end of month");
  assert.equal(en("décembre 2026"), "December 2026");
  assert.equal(en("BLI-1 — Réalisée"), "BLI-1 — Completed");
  assert.equal(en("Électricité · Site 02 / Toutes les machines"), "Electrical · Site 02 / All machines");
});

test("l'anglais choisi par Merouane est conservé", () => {
  for (const [fr, expected] of [["Demandée", "Requested"], ["Demande approuvée", "Request approved"], ["Par expédition", "By shipment"], ["Par la supply chain", "By supply chain"]]) {
    assert.equal(en(fr), expected);
  }
});

test("les données saisies et le mode français restent intacts", () => {
  assert.equal(en("Pompe doseuse à membrane"), "Pompe doseuse à membrane");
  assert.equal(translateValue("Enregistrer", "fr"), "Enregistrer");
  store.engineering_language = "fr";
  assert.equal(translateText("Supprimer les notifications lues"), "Supprimer les notifications lues");
  store.engineering_language = "en";
});

test("chaque <option> porte sa valeur : la traduction ne change pas ce qui est enregistré", () => {
  const bad = [];
  for (const file of files) for (const match of readFileSync(file, "utf8").matchAll(/<option\b((?:[^>{]|\{[^}]*\})*)>/g))
    if (!/\bvalue\s*=|\{\.\.\./.test(match[1])) bad.push(file.slice(root.length + 1) + " : " + match[0]);
  assert.deepEqual(bad, []);
});
