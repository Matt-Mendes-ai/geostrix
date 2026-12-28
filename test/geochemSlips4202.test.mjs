// TASKS.csv #4202 (the remainder of #4194, the #4143 Kendal review's small slips in Geochem) — fixed here: (3) Best intercepts' Element list read 'Cu (ppm)' while Show in was % and the table
// was in %, (6) Calc. element reopened on step 2 after an Add and its Metal equivalent preset opened on gold in a copper-molybdenum project, (7) a ratio on an element every result of which is below
// detection said "check that every element in it has results", (8) QAQC: 'No standard is inserted more than once.' with no standards at all, and the Blanks table had no sample id.
// Not fixed (see the commit message): (5), (10) (already disabled with no log), (11), (12). SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { suggestedBase } from "../src/lib/equivalentElement.js";
import { addCalculatedElement } from "../src/lib/calcElement.js";
import { blankRows } from "../src/lib/qaqc.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(6) the Metal equivalent preset starts from the lead commodity the data give, else as before (gold, copper, silver, zinc, the first)", () => {
  const els = ["Au", "Cu", "Mo", "Zn"].map((symbol) => ({ symbol }));
  assert.equal(suggestedBase(els), "Au", "no lead: as before");
  assert.equal(suggestedBase(els, "Cu"), "Cu", "a copper-molybdenum project's lead");
  assert.equal(suggestedBase(els, "Mo"), "Mo");
  assert.equal(suggestedBase(els, "Pb"), "Au", "a lead that is not an element of the list is ignored");
  assert.equal(suggestedBase([{ symbol: "Cu" }, { symbol: "Calc", calculated: { expr: "Cu" } }], "Calc"), "Cu", "never a calculated element");
  const g = read("../src/components/GeochemCalcElement.jsx"); // its own file since #5949
  assert.match(g, /eq: \{ base: suggestedBase\(calcEls, onSurface \? leadFor\(surfaceSamples, surfaceElements\) : leadFor\(assays, assayElements\)\), rows: \{\} \}/);
});

test("(6) the Calculated element form is one card since #5779, so it always opens on all of it; other step panes keep 'fresh'", () => {
  const sp = read("../src/components/StepPane.jsx");
  assert.match(sp, /fresh = false, names = false, tiles: cards = false \}\) \{/); assert.match(sp, /\(fresh \? null : kept\.get\(id\)\) \?\? \(start === "result" \? last : start\)/);
  const g = read("../src/modules/GeochemModule.jsx");
  assert.match(read("../src/components/GeochemCalcElement.jsx"), /<SideCard data-calc-form=""/); assert.doesNotMatch(g, /StepPane/);
});

test("(7) a ratio whose denominator is below detection on every row says so, not 'check that every element has results'", () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ hole_id: "H", from: i, to: i + 1, values: { Cu: 100 + i, Th: 0.5 }, qualifiers: { Th: "<" } }));
  const els = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Th", unit: "ppm" }];
  assert.throws(() => addCalculatedElement(rows, els, "CuTh", "Cu / Th"), /Every Th result is below detection\./);
  // a missing element is still the old message
  const none = rows.map((r) => ({ ...r, values: { Cu: r.values.Cu } }));
  assert.throws(() => addCalculatedElement(none, els, "CuTh", "Cu / Th"), /check that every element in it has results/);
  // some results above detection: it computes
  const some = rows.map((r, i) => (i < 2 ? { ...r, values: { ...r.values, Th: 4 }, qualifiers: {} } : r));
  assert.equal(addCalculatedElement(some, els, "CuTh", "Cu / Th").computed, 2);
});

test("(8) blank rows carry their sample id when they have one, and the table shows the column only then; no standards at all is said so", () => {
  const rows = [{ hole_id: "BLK", from: 0, to: 1, sample_id: "E068049", sample_type: "blank", values: { Cu: 3 } }, { hole_id: "BLK", from: 0, to: 1, sample_type: "blank", values: { Cu: 4 } }];
  const b = blankRows(rows, "Cu", { Cu: "ppm" }, null);
  assert.equal(b[0].sample_id, "E068049"); assert.ok(!("sample_id" in b[1]), "no key without an id (existing deepEqual pins stay true)");
  const q = read("../src/components/QAQCPanel.jsx");
  assert.match(q, /ids = blanks\.some\(\(b\) => b\.sample_id\);[\s\S]*\{ids && <th style=\{thL\}>\{tr\("Sample ID"\)\}<\/th>\}/);
  assert.match(q, /\{tr\("No standards found\."\)/);
});

test("(3) the Element list names the shown unit for the chosen element", () => {
  assert.match(read("../src/components/BestIntercepts.jsx"), /\{s\} \(\{s === symbol \? dispUnit/);
});

test("the new sentences are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`../src/locales/${l}.json`)); for (const k of ["No standards found.", "Every {list} result is below detection."]) assert.ok(d[k], `${l}: ${k}`); }
});
