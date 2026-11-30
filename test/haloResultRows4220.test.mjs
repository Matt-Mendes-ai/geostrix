// TASKS.csv #4220 (Kendal review) — the Alteration pane's Result printed 'Samples inside 123 / 225' (altered / all sample points) where the halo held 101 of the 123,
// and the search unrounded ('602.405 m'). Now Samples inside is the code's points the body holds, Altered samples is the old pair, the search is whole metres.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alterationResult } from "../src/lib/paneSteps.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4220 the Result step reads the points inside from the record", () => {
  const a = alterationResult([{ name: "Alteration halo: EP", params: { tool: "alteration halo (indicator envelope)", target: "EP", samplePoints: 225, alteredSamplePoints: 123, samplesInside: { inside: 101, of: 123 }, searchRadiusM: 602.405 } }]);
  assert.deepEqual([a.inside, a.insideOf, a.altered, a.samples, a.searchM], [101, 123, 123, 225, 602.405]);
  assert.deepEqual([alterationResult([{ params: { tool: "unit body (indicator envelope)" } }]).inside], [null]);
  const pane = read("../src/modules/viewer/panes/AlterationPane.jsx");
  assert.ok(pane.includes('ar.inside != null ? { label: tr("Samples inside"), value: `${Number(ar.inside).toLocaleString()} / ${Number(ar.insideOf).toLocaleString()}`'));
  assert.ok(pane.includes('{ label: tr("Altered samples"), value: `${Number(ar.altered).toLocaleString()} / ${Number(ar.samples).toLocaleString()}`'));
  assert.ok(pane.includes("m(ar.searchM == null ? null : Math.round(ar.searchM))"));
});
