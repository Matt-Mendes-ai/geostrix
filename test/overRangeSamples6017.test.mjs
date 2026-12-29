// TASKS.csv #6017 — an ordinary surface sample reported '>100' was kept as an exact 100: only the QC rows held the mark. Made-up samples.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { mergeSurfaceSamples, readAssayCell } from "../src/lib/geochem.js";
import { qualifierOf, flaggedSymbols, overAfterFill } from "../src/lib/assayFlags.js";
import { surfaceSampleRows, surfaceSampleFeatures } from "../src/lib/overlayExport.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { duplicatePairsSurface } from "../src/lib/surfaceQaqc.js";
import { fileCeiling } from "../src/lib/qaqc.js";
import { changeElementBasis } from "../src/lib/oxideBasisChange.js";
import { samplesTableRows } from "../src/lib/samplesTable.js";
import { surfaceTableSpec } from "../src/lib/sqlSurfaceTable.js";
import { assayValueText } from "../src/lib/viewer/identify.js";
import { sampleValueText } from "../src/lib/viewer/sampleTip.js";
import { sampleLabelText } from "../src/lib/viewer/holeLabels.js";
import { waSurface } from "../src/lib/sampleWa.js";

const s = (sample_id, values, more = {}) => ({ sample_id, x: 1, y: 2, z: null, medium: "soil", values, ...more });
const over = s("P", { Au: 100, Cu: 40 }, { over: ["Au"], bdl: ["Cu"] });

test("one reader for the mark: '>' from the over list, as '<' from the bdl list", () => {
  assert.equal(qualifierOf(over, "Au"), ">"); assert.equal(qualifierOf(over, "Cu"), "<"); assert.equal(qualifierOf(over, "Zn"), null);
  assert.deepEqual(flaggedSymbols([s("A", { Au: 1 }), over], ["Au", "Zn", "Cu"]), ["Au", "Cu"]);
});

test("a second import: the mark goes with a new result, and stays when the file has no result for that element", () => {
  const merge = (b) => mergeSurfaceSamples([over], [s("P", b.values || {}, b)]).samples[0];
  assert.equal(merge({ values: { Au: 200 } }).over, undefined, "a rerun of 200");
  assert.equal(merge({ values: { Au: 200 } }).values.Au, 200);
  assert.deepEqual(merge({ values: { Zn: 5 } }).over, ["Au"], "another element only");
  assert.deepEqual(merge({ values: { Au: 150 }, over: ["Au"] }).over, ["Au"], "still over, at a higher limit: once");
  assert.equal(merge({ values: { Au: 3 }, bdl: ["Au"] }).over, undefined);
  assert.equal(merge({ nd: ["Au"] }).over, undefined);
  const marked = { ...s("P", { Au: 10, Cu: 9 }), qualifiers: { Au: ">", Cu: ">" } }; // Grade stats' 'mark as over the limit'
  assert.deepEqual(mergeSurfaceSamples([marked], [s("P", { Au: 200 })]).samples[0].qualifiers, { Cu: ">" });
});

test("the over-range column's own result replaces the mark, unless it is over its limit too", () => {
  assert.deepEqual(overAfterFill(["Au", "Cu"], "Cu", null), ["Au"]);
  assert.deepEqual(overAfterFill(["Cu"], "Cu", ">"), ["Cu"]);
  assert.deepEqual(overAfterFill([], "Cu", null), []);
});

test("saved, opened, and written to a CSV that reads back the same", () => {
  const again = JSON.parse(JSON.stringify(over)), els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }];
  const rows = Papa.parse(toExportCsv(surfaceSampleRows([again, s("Q", { Au: 100 })], els)), { header: true, skipEmptyLines: true }).data;
  assert.deepEqual(rows.map((r) => r.Au_ppm), [">100", "100"]); assert.equal(rows[0].Cu_ppm, "<80");
  const back = rows.map((r) => readAssayCell(r.Au_ppm, "bdl", 0, null, 0));
  assert.deepEqual(back.map((c) => [c.value, c.qualifier]), [[100, ">"], [100, null]]);
  // the map formats keep the number, and name the element beside it
  const f = surfaceSampleFeatures([again, s("Q", { Au: 100 })], els).features.map((x) => x.attributes);
  assert.deepEqual(f.map((a) => [a.Au_ppm, a.over_range]), [[100, "Au"], [100, ""]]);
  assert.ok(!("over_range" in surfaceSampleRows([s("Q", { Au: 100 })], els)[0]), "no column when nothing is over");
});

test("a change of unit keeps it", () => {
  const li = s("L", { Li: 1 }, { over: ["Li"] }), r = changeElementBasis([{ symbol: "Li", unit: "%" }], [li], "Li", "% Li2O");
  assert.equal(r.error, undefined); assert.ok(r.rows[0].values.Li > 2); assert.deepEqual(r.rows[0].over, ["Li"]);
});

test("shown as the lab wrote it: Identify, the hover, the labels, the samples table, SQL", () => {
  assert.equal(assayValueText(over, "Au", "ppm"), ">100 ppm");
  assert.equal(sampleValueText(over, "Au"), ">100");
  assert.equal(sampleLabelText(over, "el:Au"), ">100"); assert.equal(sampleLabelText(over, "el:Cu"), "<80.0");
  assert.equal(samplesTableRows([over], { symbol: "Au", units: { Au: "ppm" } }).rows[0][4], ">100");
  const t = surfaceTableSpec([over], [{ symbol: "Au", unit: "ppm" }]);
  assert.match(t.createSql, /"Au_q" TEXT/); assert.equal(t.toVals(over).at(-1), ">");
});

test("a duplicate of a '>100' parent is not judged as if it were 100", () => {
  const dup = [{ kind: "duplicate", sample_id: "D", parent_id: "P", values: { Au: 200 }, dupType: "field" }], u = { Au: "ppm" };
  assert.ok(!duplicatePairsSurface(dup, [over], "Au", u).some((p) => p.fails), ">100 and 200");
  assert.ok(duplicatePairsSurface(dup, [s("P", { Au: 100 })], "Au", u)[0].fails, "an exact 100 and 200");
  assert.equal(duplicatePairsSurface(dup, [s("P", { Au: 200 })], "Au", u)[0].fails, false, "a rerun of 200");
});

test("a result already marked is not offered as an unmarked ceiling", () => {
  const list = (more) => Array.from({ length: 60 }, (_, i) => s(`S${i}`, { Au: i < 30 ? 100 : i }, i < 30 ? more : {}));
  assert.equal(fileCeiling(list({}), "Au", "ppm", { Au: "ppm" })?.ceiling, 100);
  assert.equal(fileCeiling(list({ over: ["Au"] }), "Au", "ppm", { Au: "ppm" }), null);
});

test("the import gives it to samples as well as QC rows; the bundled samples' reader too", () => {
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(g, /\.\.\.\(bdl\.length \? \{ bdl \} : \{\}\),\n\s*\.\.\.\(over\.length \? \{ over \} : \{\}\),/);
  assert.match(g, /over = overAfterFill\(over, e\.symbol, readAssayCell\(r\[ol\.header\]\)\.qualifier\)/);
  assert.ok(g.indexOf("over = overAfterFill(") < g.indexOf("const rec = qcRecordFromFileRow({ sample_id: mapping.sample_id"), "before a QC row takes the list");
  const { samples } = waSurface("sample_id,x,y,z,medium,Cu_ppm\nA,1,2,,soil,>10000\nB,3,4,,soil,20\n", "soil");
  assert.deepEqual(samples.map((q) => q.over), [["Cu"], undefined]);
});
