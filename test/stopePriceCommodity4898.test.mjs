// TASKS.csv #4898 (Codex audit 26, GS-250) — a gold price per ounce was read as a copper price per pound after a model switch
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { priceFor } from "../src/lib/stopeEconomics.js";

test("#4898 a price belongs to the element it was typed for, and comes back with it", () => {
  const f = { price: "2000", priceOf: "Au" };
  assert.equal(priceFor(f, "Au"), "2000");
  assert.equal(priceFor(f, "Cu"), "");
  assert.equal(priceFor({ price: "4" }, "Cu"), "4"); // typed before this
  assert.equal(priceFor({ price: "", priceOf: "Cu" }, "Cu"), "");
  const p = fs.readFileSync(new URL("../src/components/StopesPane.jsx", import.meta.url), "utf8");
  assert.match(p, /const price = priceFor\(f, element\)/);
  assert.match(p, /priceOf: element \|\| ""/);
});
