import assert from "node:assert/strict";
import { test } from "node:test";
import { clientKey, legacyClientKey } from "./client-key";

test("names that differ only in æ, ø or å are different clients", () => {
  assert.equal(new Set(["Bø AS", "Bå AS", "Bæ AS", "B AS"].map(clientKey)).size, 4);
  assert.equal(legacyClientKey("Bø AS"), legacyClientKey("Bå AS")); // what used to happen
});
test("case, spacing and Unicode form do not matter, and plain names keep their key", () => {
  assert.equal(clientKey("  BLÅ   Kaffe "), clientKey("blå kaffe"));
  assert.equal(clientKey("Blå kaffe"), clientKey("Bla\u030a kaffe"));
  assert.equal(clientKey("Café Noir"), "cafe-noir");
  for (const n of ["Fjord Coffee Co.", "Signal & Noise Media", null]) assert.equal(clientKey(n), legacyClientKey(n));
});
