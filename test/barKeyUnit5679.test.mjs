// TASKS.csv #5679 — with assay Bars on, the key read "▮ = 5000 ppm" beside classes in per cent: the bar scale is said in the classes' unit,
// in the 3D legend and on the section key. The bars' lengths stay from the stored values.
import test from "node:test";
import assert from "node:assert/strict";
import { assayLegendGroups, assayShownUnit } from "../src/lib/legendGroups.js";
import { sectionBarSets } from "../src/lib/sectionBars.js";

const assays = Array.from({ length: 20 }, (_, i) => ({ hole_id: "A", from: i, to: i + 1, values: { Cu: 1000 + i * 200, Au: 0.5 + i * 0.1, Zn: 40 + i } }));
const assayElements = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Au", unit: "ppm" }, { symbol: "Zn", unit: "ppm" }];
const key = (o = {}) => assayLegendGroups({ assays, assayElements, assayVisible: true, assayDisplayElements: ["Cu", "Au", "Zn"], bars: true, ...o })[0].items.map((i) => i[2].value);

test("the bar key says each element in the unit its classes are said in", () => {
  assert.deepEqual(key(), ["▮ = 0.48 %", "▮ = 2.4 g/t", "▮ = 59 ppm"]);
  assert.equal(key({ displayUnits: { Zn: "%" } })[2], "▮ = 0.0059 %"); // the unit chosen for the project (#3236)
});

test("the section's bar key reads the same, and the lanes keep the stored scale", () => {
  const units = { Cu: "ppm", Au: "ppm", Zn: "ppm" };
  const { keyRows, assayLanes } = sectionBarSets({ holeIds: new Set(["A"]), assay: { on: true, rows: assays, syms: ["Cu", "Au"], units, hue: () => "#000", shown: (s) => assayShownUnit(assays, s, units[s]) } });
  assert.deepEqual(keyRows.map((r) => r[0]), ["Assay bars: Cu ▮ = 0.48 %", "Assay bars: Au ▮ = 2.4 g/t"]);
  assert.equal(assayLanes.Cu.full, 4800);
});
