// TASKS.csv #4303 (sheet-fitting R5; Kendal review #4281) — the Layout keys: a group stays in one column, the intercept labels' cut-off is in
// the key, and a value grid's band along the ground line is keyed by its colour bar. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { legendBlocks, legendBoxFit, legendFit, rowChunks } from "../src/lib/legendFit.js";
import { sectionIntercepts, interceptKeyRows } from "../src/lib/sectionIntercepts.js";
import { mapKeyRows } from "../src/lib/sectionMaps.js";

const H = (t) => [t, null, { heading: true }], R = (t) => [t, "#336699"];
const rowH = (it) => (it?.[2]?.heading ? 20 : 17), labelW = () => 60;

test("(a) a group that fits a column is one block; a taller one keeps the blocks of before", () => {
  const items = [H("Copper"), R("Cu 1"), H("SWIR"), R("0"), R("0.25"), R("0.5"), R("0.75"), R("1")];
  const heights = items.map(rowH);
  const b = legendBlocks(items, heights, 200);
  assert.deepEqual(b.map((x) => [x.from, x.to, !!x.whole]), [[0, 2, false], [2, 8, true]]); // a heading with one row is a pair, as before
  const tall = legendBlocks(items, heights, 60); // SWIR (105 px) taller than a column: heading + first row, then row by row
  assert.deepEqual(tall.map((x) => [x.from, x.to]), [[0, 2], [2, 4], [4, 5], [5, 6], [6, 7], [7, 8]]);
});

test("(a) the box fit moves a whole group to the next column instead of splitting it", () => {
  // column of 120 px (boxH 160 - head 40): Copper (37) + SWIR (105) = 142 does not fit; before, SWIR's last rows ran into column 2
  const items = [H("Copper"), R("Cu 1"), H("SWIR"), R("0"), R("0.25"), R("0.5"), R("0.75"), R("1")];
  const f = legendBoxFit(items, { boxH: 160, cols: 2, rowH, labelW });
  assert.equal(f.shown, items.length);
  const chunks = rowChunks([[0, 1], [2, 3], [4], [5], [6], [7]], f.blocks);
  assert.deepEqual(chunks.map((c) => [c.whole, c.rows.map((r) => r[0])]), [[false, [0]], [true, [2, 4, 5, 6, 7]]]);
  // the page-led fit takes one more column when the groups need it, within the room
  const g = legendFit(items, { y: 794 - 30 - 160, rowH, labelW });
  assert.equal(g.shown, items.length);
  assert.ok(g.blocks.some((x) => x.whole && x.from === 2));
});

test("(a) the legend element wraps a whole group so the columns never split it", () => {
  const lm = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(lm, /\{rowChunks\(rowsOf, legendLay\.blocks\)\.map\(\(ch\) => \(ch\.whole\n?\r?\s*\? <div key=\{`g\$\{ch\.rows\[0\]\[0\]\}`\} data-legend-group="" style=\{\{ breakInside: "avoid"/);
});

test("(b) the intercept labels' cut-off is in the key, one line per element", () => {
  const pt = (hole_id, from, value) => ({ hole_id, assay: { sym: "Cu", u: "ppm", value, from, to: from + 2 } });
  const points = [pt("DH-23-001", 0, 100), pt("DH-23-001", 2, 1200), pt("DH-23-001", 4, 1500), pt("DH-23-001", 6, 90), pt("DH-23-002", 0, 900), pt("DH-23-002", 2, 950)];
  const rows = interceptKeyRows(sectionIntercepts(points, { cutoffs: { Cu: "800" } }));
  assert.deepEqual(rows, [["Intercepts", null, { heading: true }], ["Cu ≥ 800 ppm, ≤ 2 m dilution", null, { note: true }]]);
  assert.deepEqual(interceptKeyRows([]), []);
  const sw = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(sw, /gradeLabelMode === "intercepts" && data\?\.points \? interceptKeyRows\(sectionIntercepts\(\[\.\.\.data\.points, \.\.\.\(data\.assayBelow \|\| \[\]\)\], \{ cutoffs: interceptCutoffs \}\)\) : \[\]/);
  assert.match(sw, /ribbonOrder\(data\.intervals\)\), \.\.\.cutoffRows\] : \[\]\);/);
});

test("(c) a value grid's band is keyed by its colour bar; a band with unit names keeps its rows", () => {
  const ramp = { colors: ["#440154", "#21918c", "#fde725"], min: 100, max: 200, minLabel: "≤ 100", maxLabel: "≥ 200" };
  const maps = { layers: [
    { id: "raster:tmi", name: "tmi.grd", keyName: "Magnetics (TMI): nT", kind: "raster", visible: true, spans: [{ from: 0, to: 50, colour: "#440154" }], ramp },
    { id: "raster:geo", name: "Geology", kind: "raster", visible: true, spans: [{ from: 0, to: 50, colour: "#aa0000", label: "Basalt" }], ramp },
    { id: "raster:off", name: "Elsewhere", kind: "raster", visible: true, spans: [], ramp },
  ] };
  const rows = mapKeyRows(maps, ["raster:tmi", "raster:geo", "raster:off"]);
  assert.deepEqual(rows.filter(([l]) => l.startsWith("Magnetics")).map(([l]) => l), ["Magnetics (TMI) – nT: ≤ 100", "Magnetics (TMI) – nT: 125", "Magnetics (TMI) – nT: 150", "Magnetics (TMI) – nT: 175", "Magnetics (TMI) – nT: ≥ 200"]); // the clipped ends marked
  assert.deepEqual(rows.filter(([l]) => l.startsWith("Geology")), [["Geology: Basalt", "#aa0000"]]);
  assert.ok(!rows.some(([l]) => l.startsWith("Elsewhere"))); // not on the line: no key
  const b = readFileSync(new URL("../src/lib/sectionMapsBuild.js", import.meta.url), "utf8");
  assert.match(b, /const bar = legend \? null : rasterLegendGroups\(\[\{ \.\.\.r, visible: true \}\]\)\[0\], ramp = bar\?\.ramp\?\.colors\?\.length \? \{ ramp: bar\.ramp, keyName: bar\.label \} : \{\};/);
});
