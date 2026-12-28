// TASKS.csv #4933 (Codex audit 29, GS-285) — the gravity reductions read every survey as mGal: a free-air anomaly stored in µGal (1,000) went in
// as 1,000 mGal, and the surveys it made were labelled mGal. The survey's units now scale its values to mGal before they are classified
// (absolute or anomaly) and reduced; units GeoStrix does not know are refused, not guessed. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gravityUnitScale } from "../src/lib/gravityReduction.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

test("known gravity units scale to mGal", () => {
  assert.equal(gravityUnitScale("mGal"), 1);
  assert.equal(gravityUnitScale("µGal"), 0.001);
  assert.equal(gravityUnitScale("uGal"), 0.001);
  assert.equal(gravityUnitScale("μGal"), 0.001); // Greek mu
  assert.equal(gravityUnitScale("gu"), 0.1);
  assert.equal(gravityUnitScale("m/s²"), 1e5);
  // equivalent surveys give the same mGal through the plate correction's input
  assert.equal(1000 * gravityUnitScale("µGal"), 1 * gravityUnitScale("mGal"));
});

test("no units stated: mGal, as before (the control)", () => {
  assert.equal(gravityUnitScale(""), 1);
  assert.equal(gravityUnitScale(null), 1);
});

test("units that are not gravity's are refused", () => {
  assert.equal(gravityUnitScale("nT"), null);
  assert.equal(gravityUnitScale("counts"), null);
});

test("wired: the box scales the values before the median and the request, and refuses unknown units", () => {
  const box = readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /const scale = gravityUnitScale\(units\)/);
  assert.match(box, /const mg = \(r\) => r\.value \* \(scale \?\? 1\)/);
  assert.match(box, /if \(scale == null\) \{ setMsg/);
  const g = geophysicsSource();
  assert.match(g, /<GravityReductionBox [^>]*units=\{meta\.units \|\| ""\}/);
});
