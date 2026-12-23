// TASKS.csv #5471 — no pixel size the file did not give, and depth is how strong the absorption is, not how much mineral there is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FEATURES } from "../src/lib/hyperspectral.js";

test("#5471 the texts", () => {
  assert.doesNotMatch(readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8"), /60 m pixels/);
  for (const f of Object.values(FEATURES)) assert.match(f.what, /^Depth: absorption strength\./);
});
