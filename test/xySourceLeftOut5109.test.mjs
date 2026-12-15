// TASKS.csv #5109 — the X-Y plot's footnote counted every row the plot did not use as a reading of the other source. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLeftOut } from "../src/lib/qaqc.js";

const lab = { hole_id: "A", from: 0, to: 1 };
const pxrf = { hole_id: "A", from: 1, to: 2, source: "pXRF" };
const total = { hole_id: "A", from: 2, to: 3, excluded: "total" }; // left out in QAQC > Totals: not a pXRF reading
const all = [lab, lab, pxrf, total];

test("#5109 only the other source's readings are counted", () => {
  assert.equal(sourceLeftOut(all, [lab, lab], "lab", false), 1);
  assert.equal(sourceLeftOut(all, [pxrf], "pxrf", false), 2);
  assert.equal(sourceLeftOut(all, [lab, lab, pxrf], "both", false), 0);
});

test("#5109 surface samples have no lab / pXRF split", () => {
  assert.equal(sourceLeftOut(all, [{}, {}, {}, {}, {}, {}], "lab", true), 0);
});

test("#5109 the plot's footnote uses that count", () => {
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g, /sourceLeftOut\(assays, sourceAll, plotSource, diagSurface\)/);
  assert.doesNotMatch(g, /assays\.length - sourceAll\.length/);
});
