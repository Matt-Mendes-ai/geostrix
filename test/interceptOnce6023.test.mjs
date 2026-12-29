// TASKS.csv #6023 — Best intercepts' P90, median, Q3 and highest value are read from one list of grades per rows and element, and its rows are grouped by hole once. The numbers are
// those the separate passes gave, and another list of rows (an edited assay, the QC choice, another project) or another element never shows an old one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeQuantile, gradeMax, eligibleRows } from "../src/lib/interceptSuggest.js";
import { computeBestIntercepts, makeRangeAverager, groupAssayRowsByHole } from "../src/lib/geochem.js";
import { lengthQuantile } from "../src/lib/arrayStats.js";

let seed = 3;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const make = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: `H-${Math.floor(i / 20)}`, from: (i % 20) * 1.5, to: (i % 20) * 1.5 + pick([0, 0.3, 1.5]),
  values: { Au: pick([null, 0, -1, "2.5", NaN, rnd() * 10, 0.02, 0.02]), Cu: +(rnd() * 900).toPrecision(3) } }));
// each percentile by its own pass over the rows, as it was worked out
const alone = (rows, s, q) => { const r = rows.map((a) => ({ v: Number(a.values[s]), w: Number(a.to) - Number(a.from) })).filter((x) => Number.isFinite(x.v) && x.v > 0); return r.length ? lengthQuantile(r.map((x) => x.v), r.map((x) => (x.w > 0 ? x.w : 1)), q) : null; };
const highest = (rows, s) => rows.reduce((m, a) => { const v = Number(a.values[s]); return Number.isFinite(v) && v > 0 && (m == null || v > m) ? v : m; }, null);

test("#6023 the P90, the median, Q3 and the highest value are to the last digit those of separate passes, whatever the order they are asked in", () => {
  for (let k = 0; k < 40; k++) {
    const rows = make(1 + Math.floor(rnd() * 400));
    for (let j = 0; j < 12; j++) {
      const s = pick(["Au", "Cu", "Zn"]), q = pick([0.5, 0.75, 0.9, 0, 1]);
      assert.equal(gradeQuantile(rows, s, q), alone(rows, s, q), `list ${k}, ${s}, ${q}`);
      if (j % 3 === 0) assert.equal(gradeMax(rows, s), highest(rows, s));
    }
  }
  assert.equal(gradeQuantile(null, "Au", 0.9), null); assert.equal(gradeMax(undefined, "Au"), null); assert.equal(gradeQuantile([], "Au", 0.9), null);
});

test("#6023 the three percentiles and the highest value read each row's grade once", () => {
  let read = 0;
  const rows = make(300).map((a) => new Proxy(a, { get(o, k) { if (k === "values") read++; return o[k]; } }));
  for (const q of [0.9, 0.5, 0.75, 0.9]) gradeQuantile(rows, "Cu", q);
  gradeMax(rows, "Cu");
  assert.equal(read, rows.length);
});

test("#6023 an edited assay, the QC choice, another project and another element give their own numbers", () => {
  const rows = make(200), before = gradeQuantile(rows, "Cu", 0.9);
  const edited = rows.map((a, i) => (i < 60 ? { ...a, values: { ...a.values, Cu: 5000 } } : a)); // an edit makes a new list
  assert.equal(gradeQuantile(edited, "Cu", 0.9), 5000); assert.equal(gradeMax(edited, "Cu"), 5000);
  assert.equal(gradeQuantile(rows, "Cu", 0.9), before);
  assert.notEqual(gradeQuantile(rows, "Au", 0.9), before);
  assert.equal(gradeQuantile(rows, "Cu", 0.9), before);
  const withTotals = [...rows, ...Array.from({ length: 100 }, (_, i) => ({ hole_id: "H-1", from: 100 + i, to: 101 + i, values: { Cu: 9000 }, excluded: "total" }))];
  assert.equal(gradeQuantile(eligibleRows(withTotals, false), "Cu", 0.9), before);
  assert.equal(gradeQuantile(eligibleRows(withTotals, true), "Cu", 0.9), 9000);
});

test("#6023 the rows are grouped once; each caller has its own counts, so asking twice does not double them", () => {
  const rows = make(200).filter((a) => a.to > a.from);
  rows.push({ ...rows[0] }, { hole_id: "H-0", from: 200, to: 201, values: { Cu: -5 } });
  const one = groupAssayRowsByHole(rows), two = groupAssayRowsByHole(rows);
  assert.equal(one.byHole, two.byHole); assert.notEqual(one.stats, two.stats);
  const units = { Cu: "ppm", Au: "ppm" }, run = (c) => computeBestIntercepts(rows, "Cu", "ppm", units, { cutoff: c });
  const first = run(400), again = run(400);
  assert.deepEqual(again, first); assert.deepEqual(again.stats, first.stats);
  assert.equal(first.stats.duplicatesSkipped, 1); assert.equal(first.stats.negativeValues, 1);
  assert.deepEqual(run(400).stats, first.stats);
  assert.equal(makeRangeAverager(rows, units)("H-0", 0, 30, "Cu", "ppm"), makeRangeAverager(rows.slice(), units)("H-0", 0, 30, "Cu", "ppm"));
  const changed = rows.map((a) => ({ ...a, values: { ...a.values, Cu: 700 } }));
  assert.ok(computeBestIntercepts(changed, "Cu", "ppm", units, { cutoff: 400 }).every((r) => Math.abs(r.avgGrade - 700) < 1e-9));
});
