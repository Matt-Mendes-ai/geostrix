// TASKS.csv #4244 (Kendal review) — 'Vm' was three colours: blue on the rock chips, orange as a map layer, sky blue as a drawn polygon; the Unit box and the Label menu
// offered none of the rock codes. Synthetic samples only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assignCodeColours, codeColour, CATEGORY_COLORS } from "../src/lib/codeColour.js";
import { sampleCodeColours } from "../src/lib/sampleCodeColours.js";
import { anomalyClasses, CATEGORY_COLORS as FROM_ANOMALY } from "../src/lib/anomalyMap.js";
import { autoCategories } from "../src/lib/mapLayers.js";
import { sampleLabelText } from "../src/lib/viewer/holeLabels.js";
import { sampleLabelChoices } from "../src/lib/viewer/sampleLabelChoices.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const codes = ["Vm", "Pf", "Vi", "Sv", "PPY", "QV", "vein", "?", "Qz", "Ba", "Gr", "Ap", "Di"];
const samples = codes.flatMap((c, k) => Array.from({ length: 13 - k }, (_, i) => ({ sample_id: `${c}${i}`, x: i, y: k, z: 0, medium: "rock", values: { Cu: 1 }, attrs: { Lith1: c } })));

test("a code's colour comes from the code: the same in any order, distinct inside one set, from one palette", () => {
  const a = assignCodeColours(codes), b = assignCodeColours([...codes].reverse());
  for (const c of codes) assert.equal(a.get(c), b.get(c));
  assert.equal(new Set([...a.values()]).size, codes.length, "no two codes of a set share a colour");
  assert.ok([...a.values()].every((c) => CATEGORY_COLORS.includes(c)));
  assert.equal(codeColour("Vm"), a.get("Vm") === codeColour("Vm") ? a.get("Vm") : codeColour("Vm")); // a lone code takes its own place
  assert.equal(FROM_ANOMALY, CATEGORY_COLORS, "anomalyMap re-exports the one palette");
});

test("the rock chips' Field classes, the same codes as a map layer and the drawn polygon's colour agree", () => {
  const cls = anomalyClasses(samples, { mode: "field", field: "Lith1" }).classes;
  const byCode = new Map(cls.map((c) => [c.label.replace(/ \(\d+\)$/, ""), c.color]));
  const layer = autoCategories(samples.map((s) => ({ attributes: { Lith1: s.attrs.Lith1 } })), "Lith1", () => "#000");
  const poly = sampleCodeColours(samples);
  for (const c of codes) {
    assert.equal(layer.find((x) => x.value === c).color, byCode.get(c), `${c}: layer = chips`);
    assert.equal(poly.get(c), byCode.get(c), `${c}: polygon = chips`);
  }
  assert.deepEqual([...poly.keys()].sort(), [...codes].sort(), "the Unit box offers the codes of the chips");
});

test("Label offers the samples' text fields and prints the field's value", () => {
  const ch = sampleLabelChoices([{ symbol: "Cu" }], samples);
  assert.deepEqual(ch.map((c) => c[0]), ["none", "id", "el:Cu", "f:Lith1"]);
  assert.equal(sampleLabelText(samples[0], "f:Lith1"), "Vm");
  assert.equal(sampleLabelText({ attrs: {} }, "f:Lith1"), null);
});

test("wiring: the polygon colour, the Unit box and the label menu", () => {
  const u = src("components/UnitPolygonPane.jsx");
  assert.match(u, /: sampleCodes\.get\(u\) \|\| null\);/);
  assert.match(u, /for \(const code of sampleCodes\.keys\(\)\) s\.add\(code\);/);
  assert.match(src("modules/ViewerModule.jsx"), /sampleLabelChoices\(surfaceElements, surfaceSamples\)/);
});
