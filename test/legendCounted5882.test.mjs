// TASKS.csv #5882 — a 3D DC / IP model's legend covers every block it draws: its classes run from the lowest to the highest block counted (its min and max
// are the 2nd and 98th percentiles its colours are stretched over), and its ramp reads <= and >= where blocks lie beyond its ends
import test from "node:test";
import assert from "node:assert/strict";
import { voxelLegendGroups } from "../src/lib/legendGroups.js";
import { sectionModelLegend } from "../src/lib/sectionLegend.js";
import { classifyBreaks, colorForVoxelValue, paletteColorsHex } from "../src/lib/layers.js";
import { sortedShownValues } from "../src/lib/voxelStretch.js";
import { countedRange } from "../src/lib/viewer/geomath.js";
import { defaultModelLegend } from "../src/lib/modelDefaultStops.js";
import { conductiveHotStops } from "../src/lib/inversion.js";
import { percentile } from "../src/lib/arrayStats.js";

// 1,000 measured blocks from 40 to about 2,300, few of them near either end, and 200 unmeasured from 10 to 4,000
const measured = Array.from({ length: 1000 }, (_, i) => Math.sqrt(40 * 2300) * Math.exp(((2 * i) / 999 - 1) ** 3 * 0.5 * Math.log(2300 / 40)));
const beyond = Array.from({ length: 200 }, (_, i) => 10 + (i / 199) * 3990);
const cells = [...measured.map((value) => ({ value })), ...beyond.map((value) => ({ value, unmeasured: true }))].map((c, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, support: 1, ...c }));
const lo = percentile(measured, 0.02), hi = percentile(measured, 0.98);
const model = { id: "m", name: "Resistivity (ohm·m) — 3D", property: "Resistivity (ohm·m)", source: "simpeg", method: "dc-3d", cells, min: lo, max: hi, stops: conductiveHotStops(lo, hi), colorMode: "continuous", threshold: 10, rangeMax: 4000, supportCutoff: 0, unmeasured: "grey" };
const classed = (m, n = 5) => { const breaks = classifyBreaks([...sortedShownValues(m)], n), col = paletteColorsHex("viridis", breaks.length); return { ...m, colorMode: "discrete", stops: breaks.map((value, i) => ({ value, color: col[i] })) }; };
const group = (m) => voxelLegendGroups([m])[0], swatches = (m) => group(m).items.filter(([l]) => l !== "Extrapolated");

test("five classes: the legend has all five, from the lowest block to the highest, and every measured block's colour is in it", () => {
  assert.ok(lo > 40 && hi < 2300);
  const m = classed(model), rows = swatches(m);
  assert.equal(rows.length, 5);
  assert.match(rows[0][0], /^40(\.0)? – /);
  assert.match(rows[4][0], /^≥ /);
  const colours = new Set(rows.map((r) => r[1]));
  for (const v of measured) assert.ok(colours.has(colorForVoxelValue(m, v)), `${v}`);
});

test("Hidden reads the measured blocks as Grey does; In colour reads every block", () => {
  assert.deepEqual(countedRange(model), [measured[0], measured.at(-1)]);
  assert.deepEqual(countedRange({ ...model, unmeasured: "hide" }), [measured[0], measured.at(-1)]);
  assert.deepEqual(countedRange({ ...model, unmeasured: "colour" }), [10, 4000]);
  assert.match(swatches({ ...classed(model), unmeasured: "colour" })[0][0], /^10(\.0)? – /);
});

test("the ramp keeps its stretch and says at which end blocks lie beyond it", () => {
  const r = group(model).ramp;
  assert.deepEqual([r.min, r.max], [lo, hi]);
  assert.match(r.minLabel, /^≤ /); assert.match(r.maxLabel, /^≥ /);
  const only = (t) => group({ ...model, ...t }).ramp; // the Min / Max range of the card
  assert.ok(!only({ threshold: 60 }).minLabel.startsWith("≤")); assert.match(only({ threshold: 60 }).maxLabel, /^≥ /);
  assert.ok(!only({ rangeMax: 500 }).maxLabel.startsWith("≥")); assert.match(only({ rangeMax: 500 }).minLabel, /^≤ /);
  const wide = group({ ...model, min: 10, max: 5000, stops: [], stretch: "minmax" }).ramp; // a typed range wider than the blocks
  assert.deepEqual([/^≤/.test(wide.minLabel), /^≥/.test(wide.maxLabel)], [false, false]);
  const above = group({ ...model, threshold: 1.1 * hi }).ramp; // only blocks above the stretch: the ends are theirs, low to high
  assert.ok(above.max > above.min);
  const back = group({ ...model, ...defaultModelLegend(model) }).ramp; // Reset to default
  assert.match(back.minLabel, /^≤ /); assert.match(back.maxLabel, /^≥ /);
  const rows = sectionModelLegend([], [{ name: "r", legend: group({ ...model, unmeasured: "hide" }) }]).map((q) => q[0]); // the section's key, and Layout's
  assert.match(rows[0], /: ≤ /); assert.match(rows.at(-1), /: ≥ /);
});

test("a model saved before the grey ground, cut by its support, has the same legend", () => {
  const old = { ...model, unmeasured: undefined, supportCutoff: 0.02, cells: cells.map(({ unmeasured, ...c }) => ({ ...c, support: unmeasured ? 0.001 : 1 })) };
  assert.deepEqual(countedRange(old), [measured[0], measured.at(-1)]);
  assert.match(group(old).ramp.maxLabel, /^≥ /);
});

test("no other model's legend changes, and no block's colour", () => {
  for (const method of ["mag", "dc-merged", undefined]) /* dc, ip: test/legendLines5890.test.mjs */ {
    assert.equal(countedRange({ ...model, method }), null);
    const r = group({ ...model, method }).ramp;
    assert.deepEqual([/^≤/.test(r.minLabel), /^≥/.test(r.maxLabel)], [false, false], String(method));
  }
});
