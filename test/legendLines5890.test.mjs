// TASKS.csv #5890 — an inverted DC / IP line's legend covers every block it draws, as a 3D model's does (#5882): classes from the lowest to the highest,
// and <= / >= where blocks lie beyond the colour bar; the section's picture says so too, and the legend picture in a KMZ carries the group's note (#5863)
import test from "node:test";
import assert from "node:assert/strict";
import { voxelLegendGroups } from "../src/lib/legendGroups.js";
import { sectionModelLegend } from "../src/lib/sectionLegend.js";
import { classifyBreaks, colorForVoxelValue, paletteColorsHex } from "../src/lib/layers.js";
import { countedRange, voxelCellShown } from "../src/lib/viewer/geomath.js";
import { conductiveHotStops, spectrumStops } from "../src/lib/inversion.js";
import { percentile } from "../src/lib/arrayStats.js";
import { renderDcipSectionPng } from "../src/lib/dcipSectionImage.js";
import { legendCanvasPng } from "../src/lib/projectKmzExport.js";

// a line of 100 columns by 11 cells: the ten upper ones seen (60 to about 8,400 ohm.m, few near either end), the lowest one not (5 and 90,000);
// one shallow cell is weak by itself, but its column is seen below it, so it is drawn
const N = 100, D = 11, seen = Array.from({ length: N * (D - 1) }, (_, i) => Math.sqrt(60 * 8400) * Math.exp(((2 * i) / (N * (D - 1) - 1) - 1) ** 3 * 0.5 * Math.log(8400 / 60)));
const value = (i, j) => (j === D - 1 ? (i % 2 ? 5 : 90000) : seen[j * N + i]), support = (i, j) => (j === D - 1 ? 0.001 : i === 0 && j === 0 ? 0.001 : 1);
const cells = [];
for (let j = 0; j < D; j++) for (let i = 0; i < N; i++) cells.push({ x: i * 10, y: 0, z: -j * 10, dx: 10, dy: 10, dz: 10, value: value(i, j), support: support(i, j) });
const own = cells.filter((c) => c.support >= 0.02).map((c) => c.value), lo = percentile(own, 0.02), hi = percentile(own, 0.98);
const line = { id: "l", name: "Resistivity (ohm·m) — DC line L1", property: "Resistivity (ohm·m)", source: "simpeg", method: "dc", cells, min: lo, max: hi, stops: conductiveHotStops(lo, hi), colorMode: "continuous", supportCutoff: 0.02 };
const deep = { ...line, name: `${line.name}, extrapolated to the model depth`, supportCutoff: 0 };
const group = (m) => voxelLegendGroups([m])[0], drawn = (m) => m.cells.filter((c) => voxelCellShown(m, c)).map((c) => c.value);
const classed = (m, n = 5) => { const breaks = classifyBreaks(drawn(m).sort((a, b) => a - b), n), col = paletteColorsHex("viridis", breaks.length); return { ...m, colorMode: "discrete", stops: breaks.map((v, i) => ({ value: v, color: col[i] })) }; };

test("five classes: all five are in the legend, from the lowest block drawn to the highest", () => {
  for (const m of [classed(line), classed(deep), classed({ ...line, method: "ip" })]) {
    const rows = group(m).items, colours = new Set(rows.map((r) => r[1]));
    assert.equal(rows.length, 5);
    for (const v of drawn(m)) assert.ok(colours.has(colorForVoxelValue(m, v)), `${v}`);
  }
  assert.match(group(classed(line)).items[0][0], /^60(\.0)? – /);
  assert.match(group(classed(line)).items[4][0], /^≥ /);
});

test("only the blocks drawn count: not those below the depth of investigation, unless the line is shown to the model depth", () => {
  assert.deepEqual(countedRange(line), [seen[0], seen.at(-1)]); // seen[0] is the weak cell above a seen one
  assert.deepEqual(countedRange(deep), [5, 90000]);
});

test("the colour bar keeps its stretch and reads <= and >= where blocks lie beyond it: the 3D View, a section's key, Layout", () => {
  const r = group(line).ramp;
  assert.deepEqual([r.min, r.max], [lo, hi]);
  assert.match(r.minLabel, /^≤ /); assert.match(r.maxLabel, /^≥ /);
  const rows = sectionModelLegend([], [{ name: "r", legend: group(line) }]).map((q) => q[0]);
  assert.match(rows[0], /: ≤ /); assert.match(rows.at(-1), /: ≥ /);
  const inside = group({ ...line, threshold: lo, rangeMax: hi }).ramp; // the card's range cut to the stretch: nothing beyond
  assert.deepEqual([/^≤/.test(inside.minLabel), /^≥/.test(inside.maxLabel)], [false, false]);
});

test("an observed chargeability line reads as before: from its lowest block, open at the 98th percentile", () => {
  const vals = drawn(line), top = percentile(own, 0.98);
  const ip = group({ ...line, method: "ip", min: Math.min(...vals), max: Math.max(...vals), stops: spectrumStops(0, top) }).ramp;
  assert.match(ip.minLabel, /^60/); assert.match(ip.maxLabel, /^≥ [\d,]+$/);
});

// a canvas that keeps its texts
function onCanvas(run) {
  const texts = [], was = globalThis.document;
  const g = new Proxy({}, { get: (t, k) => (k === "fillText" ? (s, x, y) => texts.push([s, y]) : k === "measureText" ? (s) => ({ width: String(s).length * 6 }) : k === "createPattern" ? () => "hatch" : k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  const canvas = { getContext: () => g, toDataURL: () => "data:image/png;base64,AA" };
  globalThis.document = { createElement: () => canvas };
  try { const out = run(); return { out, texts, height: canvas.height }; } finally { globalThis.document = was; }
}

test("the section's picture: <= and >= only where a cell drawn in colour lies beyond", () => {
  const at = (f) => cells.map(f), sec = { s: at((c) => c.x), z: at((c) => c.z), ds: at(() => 10), dz: at(() => 10), support: at((c) => c.support), resistivity: at((c) => c.value), chargeability: at((c) => c.value / 1000) };
  const result = { cells: sec, electrodes: [], phi_d: 1, target: 1, ip: { phi_d: 1, target: 1 } };
  const ends = (field, r = result) => onCanvas(() => renderDcipSectionPng({ result: r, name: "L1", field, cutoff: 0.02 })).texts.map((t) => t[0]).filter((s) => /^([≤≥] )?[\d.,]+$/.test(s)).slice(-2);
  const rho = ends("resistivity"), ip = ends("chargeability");
  assert.match(rho[0], /^≤ /); assert.match(rho[1], /^≥ /);
  assert.equal(ip[0], "0"); assert.match(ip[1], /^≥ /);
  const flat = { ...result, cells: { ...sec, resistivity: sec.resistivity.map((v, i) => (sec.support[i] < 0.02 ? v : i % 2 ? 100 : 200)) } }; // only hatched cells beyond, and the weak one drawn
  flat.cells.resistivity[0] = 100;
  assert.deepEqual(ends("resistivity", flat), ["100", "200"]);
});

test("the legend picture in a KMZ carries the note, under the ramp or the classes, and room for it", () => {
  const g = (o) => ({ label: "Resistivity", items: [], ...o }), ramp = { colors: ["#f00", "#00f"], minLabel: "≤ 1", maxLabel: "≥ 9" }, note = "Includes unmeasured ground (extrapolated).";
  for (const o of [{ ramp }, { items: [["1 – 2", "#f00"], ["≥ 2", "#00f"]] }]) {
    const plain = onCanvas(() => legendCanvasPng(g(o))), noted = onCanvas(() => legendCanvasPng(g({ ...o, note })));
    assert.equal(plain.texts.some((t) => t[0] === note), false);
    const y = noted.texts.find((t) => t[0] === note)?.[1];
    assert.ok(y > Math.max(...plain.texts.map((t) => t[1])) && y < noted.height - 8, `${y} of ${noted.height}`);
    assert.equal(noted.height, plain.height + 18);
  }
});
