import test from "node:test";
import assert from "node:assert/strict";
import { machineUrl, scannedTag } from "../client/src/qr/qrModel.js";

test("QR : lien de la fiche machine à partir du TAG", () => {
  assert.equal(machineUrl("DHR-0005", "https://engineering-1rb3.vercel.app"), "https://engineering-1rb3.vercel.app/?m=DHR-0005");
  assert.equal(machineUrl(" U3 #1 ", "https://x.app"), "https://x.app/?m=U3%20%231");
  assert.equal(scannedTag("?m=DHR-0005"), "DHR-0005");
  assert.equal(scannedTag("?foo=1"), "");
});

test("Scanner intégré : lien QR Engineering ou TAG brut", async () => {
  const { tagFromScan } = await import("../client/src/qr/qrModel.js");
  assert.equal(tagFromScan("https://engineering-1rb3.vercel.app/?m=CFM-0003"), "CFM-0003");
  assert.equal(tagFromScan("DHR-0005"), "DHR-0005");
  assert.equal(tagFromScan("https://exemple.com/autre"), "");
  assert.equal(tagFromScan("bonjour tout le monde"), "");
});

test("tagFromScan reconnaît le QR d'une pièce de rechange", async () => {
  const { tagFromScan } = await import("../client/src/qr/qrModel.js");
  assert.equal(tagFromScan("https://engineering-1rb3.vercel.app/?p=BRG-6205"), "p:BRG-6205");
  assert.equal(tagFromScan("https://engineering-1rb3.vercel.app/?m=WSC-0007"), "WSC-0007");
});
