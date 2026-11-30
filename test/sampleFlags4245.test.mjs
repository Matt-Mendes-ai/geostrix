// TASKS.csv #4245 (Kendal review) — the SWIR mineral flags joined to the rock samples (0 / 1 columns) could not colour them: 'Colour by' listed a field only if one of its
// values was not a plain number. Synthetic samples only.
import test from "node:test";
import assert from "node:assert/strict";
import { textAttrFields, anomalyClasses } from "../src/lib/anomalyMap.js";

const mk = (i) => ({ sample_id: `S${i}`, x: i * 10, y: 0, z: 0, medium: "rock", values: { Cu: 1 }, attrs: { White_mica: i % 3 ? "1" : "0", Chlorite: i % 4 === 0 ? "NULL" : String(i % 2), Wavelength: String(2200 + i * 0.37), Lith1: i % 2 ? "Vm" : "Pf", Count: "5" } });
const samples = Array.from({ length: 40 }, (_, i) => mk(i));

test("a 0 / 1 column is offered under Colour by, a measured number too (as a ramp, #4261)", () => {
  const f = textAttrFields(samples);
  assert.ok(f.includes("White_mica") && f.includes("Chlorite") && f.includes("Lith1"));
  assert.ok(f.includes("Wavelength"), "a measured number is a field, drawn as a ramp (#4261)");
  assert.ok(!f.includes("Count"), "a constant 5 is not a flag");
});

test("its classes are present / absent, with NULL cells as no value", () => {
  const a = anomalyClasses(samples, { mode: "field", field: "Chlorite" });
  assert.deepEqual(a.classes.map((c) => c.label), ["present (20)", "absent (10)"]);
  assert.equal(a.classes.find((c) => c.label.startsWith("present")).color, "#d1495b");
  assert.ok(a.notes.some((n) => /have no/.test(n.text) && n.params.n === 10), "the 10 NULL samples are said");
  const w = anomalyClasses(samples, { mode: "field", field: "White_mica" });
  assert.deepEqual(w.classes.map((c) => c.label), ["present (26)", "absent (14)"]);
});

test("a text field keeps its codes, and 'none' is still a value of it", () => {
  const s2 = [{ sample_id: "a", x: 0, y: 0, z: 0, medium: "rock", values: {}, attrs: { Alt: "none" } }, { sample_id: "b", x: 1, y: 0, z: 0, medium: "rock", values: {}, attrs: { Alt: "NA" } }];
  assert.deepEqual(anomalyClasses(s2, { mode: "field", field: "Alt" }).classes.map((c) => c.label), ["none (1)"]);
});
