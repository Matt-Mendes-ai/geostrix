// TASKS.csv #5423 — composite on import averaged no-data codes and negative below-detection values in as grades: Au 2, -99, 4 gave -31, which the
// assay import then read as '<31'. A composited file has to agree with the same file imported whole and composited in GeoStrix. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCompositor } from "../src/lib/compositeOnRead.js";
import { compositeNote } from "../src/lib/tabular.js";
import { readAssayCell, readLoiCell, columnPositiveMax, columnDetectionLimit, compositeDownhole } from "../src/lib/geochem.js";

const run = (vals, col = "Au", lengthM = 3) => { const c = makeCompositor({ hole: "h", from: "a", to: "b", lengthM }); vals.forEach((v, i) => c.add({ h: "DH-1", a: i, b: i + 1, [col]: v })); return c.finish(); };
const near = (x, y) => assert.ok(typeof x === "number" && Math.abs(x - y) < 1e-12, `${x} is not ${y}`);
const spans = (o, col = "Au") => o.rows.map((r) => [r.a, r.b, r[col]]);

test("-99, -999 and -9999 have no value and no length: the runs either side are written apart (#4706)", () => {
  for (const code of [-99, -999, -9999, -99.99]) {
    const o = run([2, code, 4]);
    assert.deepEqual(spans(o), [[0, 1, 2], [1, 2, null], [2, 3, 4]]); assert.equal(o.stats.noData, 1);
  }
  assert.match(compositeNote(run([2, -99, 4]).stats), /1 no-data value\(s\) left out\./);
});

test("a small negative in an assay column is below detection at half its size, in either order", () => {
  for (const v of [[2, -0.005, 4], [-0.005, 2, 4], [2, 4, -0.005]]) { const o = run(v); assert.equal(o.rows.length, 1); near(o.rows[0].Au, 6.0025 / 3); assert.equal(o.stats.below, 1); }
});

test("a composite of below-detection cells alone is written at exactly the limit, whatever the notation", () => {
  for (const v of [["<0.1", "<0.1", "<0.1"], [-0.1, -0.1, -0.1], ["<0.1", -0.1, "<0.1"]]) assert.equal(run([...v, 5, 5, 5]).rows[0].Au, "<0.1");
  assert.equal(run([5, 5, 5, -0.3, -0.3, -0.3]).rows[1].Au, "<0.3");
});

test("'<' and '>' with nothing measured is a plain number, and both are counted", () => {
  const o = run(["<0.2", ">10", "<0.2"]);
  near(o.rows[0].Au, 10.2 / 3); assert.equal(o.stats.below, 2); assert.equal(o.stats.over, 1);
});

test("what only the whole column can say: an upper limit, -100 as a limit or as no data, -1 and -9 beside another limit", () => {
  const cu = run([-10, 8, 9, 9.8, 9.8, 9.8], "Cu_pct"); // the limit comes before the largest value
  near(cu.rows[0].Cu_pct, 9); assert.equal(cu.stats.over, 1);
  const p = run([-100, 60, 60, 500, 500, 500], "P_ppm"); near(p.rows[0].P_ppm, 170 / 3); // '<100'
  assert.deepEqual(spans(run([-100, 2, 2, 5, 5, 5]))[0], [0, 1, null]); // more than the column reports, and over twice it: no data
  assert.deepEqual(spans(run([-1, 2, 2, "<0.01", 5, 5])).slice(0, 2), [[0, 1, null], [1, 3, 2]]);
  near(run([-1, 2, 2, 5, 5, 5]).rows[0].Au, 4.5 / 3); // no other limit: '<1', as the import
});

test("BDL and not-assayed words in an assay column: read as the import reads them, and they do not turn it into text", () => {
  const o = run(["BDL", "BDL", 4, "NA", "NA", "NA", "<0.2", 3, 3]);
  near(o.rows[0].Au, 4.2 / 3); assert.equal(o.rows[1].Au, null); assert.equal(o.stats.noData, 3); assert.equal(o.stats.below, 3);
  assert.equal(run(["ND", "ND", "ND"]).rows[0].Au, "ND"); // no reading in the column: left as it is
  assert.equal(run(["FA-AA", "FA-AA", "NA"], "Au_method").rows[0].Au_method, "FA-AA");
});

test("other numeric columns keep their negatives, all but -99 / -999 / -9999; LOI keeps a mass gain", () => {
  near(run([-5, -9, 2], "Temp_C").rows[0].Temp_C, -4); near(run([-120, -98, 20], "Mag_nT").rows[0].Mag_nT, -66);
  assert.deepEqual(spans(run([-5, -999, -7], "Temp_C"), "Temp_C"), [[0, 1, -5], [1, 2, null], [2, 3, -7]]);
  near(run([-0.5, 1, 1], "LOI_pct").rows[0].LOI_pct, 0.5); assert.equal(run([1, 1, -10], "LOI_pct").rows[1].LOI_pct, null);
});

test("-99 outside assay columns: a code where nothing else is negative, a reading where something is; -999 is always a code", () => {
  const rqd = run([80, -99, 60, 90, 90, 90], "RQD_pct"); assert.deepEqual(spans(rqd, "RQD_pct"), [[0, 1, 80], [1, 2, null], [2, 3, 60], [3, 6, 90]]); assert.equal(rqd.stats.noData, 1);
  for (const v of [[-99, 50, 10, 20, -30, 40], [-30, 40, 20, 50, -99, 10]]) { const mag = run(v, "Mag_nT"); assert.equal(mag.rows.length, 2); near(mag.rows[0].Mag_nT, (v[0] + v[1] + v[2]) / 3); near(mag.rows[1].Mag_nT, (v[3] + v[4] + v[5]) / 3); assert.deepEqual([mag.stats.noData, mag.stats.below, mag.stats.over], [0, 0, 0]); }
  assert.deepEqual(spans(run([80, -99, -999], "RQD_pct"), "RQD_pct"), [[0, 1, 80], [1, 3, null]]);
  assert.equal(run([-99, -99, -99], "RQD_pct").rows[0].RQD_pct, null);
});

test("a column of codes alone is still in the table, empty", () => assert.deepEqual(run([-999, -999, -999]).rows, [{ h: "DH-1", a: 0, b: 3, Au: null }]));

test("a composited file and the same file imported whole and composited in GeoStrix agree", () => {
  let s = 5423; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const imported = (rows, h, sym) => {
    const max = columnPositiveMax(rows, h), dl = columnDetectionLimit(rows.map((r) => r[h]));
    return rows.map((r) => ({ hole_id: r.h, from: r.a, to: r.b, values: { [sym]: (h === "LOI_pct" ? readLoiCell(r[h], max) : readAssayCell(r[h], "bdl", max, dl, max)).value } }));
  };
  const codes = { Au: ["<0.01", -0.01, -0.005, -99, -999, -9999, -1, -9, "NS", "ND", ">100", null], Cu_pct: [-10, -0.001, "<0.001", -999, -1], P_ppm: [-100, -50, "<100", -9999, -999], LOI_pct: [-0.4, -1.2, -10, -99] };
  let compared = 0;
  for (const [h, list] of Object.entries(codes)) for (let round = 0; round < 25; round++) {
    const rows = [];
    for (const hole of ["DH-1", "DH-2"]) for (let a = 0; a < 60;) { const b = Math.min(60, a + [0.5, 1, 1.5, 2][Math.floor(rnd() * 4)]); rows.push({ h: hole, a, b, [h]: rnd() < 0.5 ? list[Math.floor(rnd() * list.length)] : +(rnd() * (h === "P_ppm" ? 150 : 9.9)).toFixed(3) }); a = b; }
    const sym = h.split("_")[0], comp = makeCompositor({ hole: "h", from: "a", to: "b", lengthM: 3 });
    rows.forEach((r) => comp.add(r));
    const at = (list2) => new Map(compositeDownhole(imported(list2, h, sym), sym, "ppm", {}, { length: 3, minCoverage: 0 }).map((c) => [`${c.hole_id}|${Math.floor(c.from / 3 + 1e-9)}`, c.avgGrade]));
    const whole = at(rows), read = at(comp.finish().rows);
    assert.deepEqual([...read.keys()].sort(), [...whole.keys()].sort(), h);
    for (const [k, v] of whole) { assert.ok(Math.abs(read.get(k) - v) < 1e-9, `${h} ${k}: ${read.get(k)} is not ${v}`); compared++; }
  }
  assert.ok(compared > 3000, `${compared} composites`);
});
