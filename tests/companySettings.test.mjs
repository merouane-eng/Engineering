import test from "node:test";
import assert from "node:assert/strict";
import {cleanCompany,COMPANY_FIELDS} from "../server/companySettings.js";

test("Société : champs nettoyés, couleur et logo validés", () => {
  const out = cleanCompany({ nom: "  ACME  ", couleur: "rouge", logo: "data:image/png;base64,AAAA", inconnu: "x" });
  assert.equal(out.nom, "ACME");
  assert.equal(out.couleur, null);
  assert.equal(out.logo, "data:image/png;base64,AAAA");
  assert.equal("inconnu" in out, false);
  assert.deepEqual(Object.keys(out).filter(k => k !== "logo").sort(), [...COMPANY_FIELDS].sort());
});

test("Société : logo refusé s'il n'est pas une image en data URL", () => {
  assert.throws(() => cleanCompany({ logo: "javascript:alert(1)" }), /Format de logo/);
  assert.throws(() => cleanCompany({ logo: "data:text/html;base64,AAAA" }), /Format de logo/);
  assert.throws(() => cleanCompany({ logo: "data:image/png;base64," + "A".repeat(800000) }), /trop volumineux/);
  assert.equal(cleanCompany({ logo: "" }).logo, null);
  assert.equal("logo" in cleanCompany({}), false);
});
