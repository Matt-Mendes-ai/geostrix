// TASKS.csv #5745 — a sample imported in feet (280 ft kept as 85.34400000000001 m) and the same sample in a table in metres (85.344, as the exports write
// it) were two samples: the import asked to replace the whole hole, and either answer was wrong for a file that only adds an element. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { ivKey, holeIvKey, metres6, mm } from "../src/lib/depthKey.js";
import { transformImportRows } from "../src/lib/localGrid.js";
import { computeBestIntercepts, countDuplicateAssayIntervals, dropHoleAssays, holesWithChangedIntervals, mergeAssayRows } from "../src/lib/geochem.js";
import { duplicatePairs } from "../src/lib/qaqc.js";
import { suggestPairs } from "../src/lib/qcPairSuggest.js";
import { assayChanges } from "../src/lib/assayStamp.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { interceptRows } from "../src/lib/drillReportExport.js";
import { drawnIntervalCount } from "../src/lib/sectionBars.js";

const FT = 0.3048, r3 = (v) => Math.round(v * 1000) / 1000, H = "DH-23-001", eu = { Au: "ppm", Cu: "ppm" };
// 30 samples of 10 ft, and of 10.5 ft (3.2004 m: the metre table has 3.200); as a project saved before this fix holds them
const feet = (step = 10, extra = {}) => Array.from({ length: 30 }, (_, i) => ({ hole_id: H, from: i * step * FT, to: (i + 1) * step * FT, values: { Au: i >= 18 && i < 26 ? 5 : 0.1 }, source: "assay", ...extra }));
const metres = (step = 10, change = (r) => r) => feet(step).map((r) => change({ ...r, from: r3(r.from), to: r3(r.to) }));

test("#5745 the numbers really differ", () => {
  assert.equal(280 * FT, 85.34400000000001);
  for (const step of [10, 10.5]) assert.ok(feet(step).filter((r, i) => r.to !== metres(step)[i].to).length > 5);
});

test("#5745 the same samples in metres are the same samples: nothing asked, nothing added, the new grades alone count", () => {
  for (const step of [10, 5, 10.5]) {
    const old = feet(step), fix = metres(step, (r) => ({ ...r, values: { Au: r.values.Au / 2 } }));
    assert.deepEqual(holesWithChangedIntervals(old, fix), []);
    const m = mergeAssayRows(old, fix, { replaceOwn: true });
    assert.deepEqual([m.rows.length, m.merged, m.added], [30, 30, 0]);
    const [best] = computeBestIntercepts(m.rows, "Au", "ppm", eu, { cutoff: 1, maxInternalDilution: 2, minLength: 2 });
    assert.equal(+best.avgGrade.toFixed(6), 2.5); // it was the mean of the old and the new
    assert.deepEqual(m.rows.map((r) => [r.from, r.to]), old.map((r) => [r.from, r.to]), "a saved project keeps its own numbers: no hair-wide gap or overlap beside a row the file does not hold");
    const c = assayChanges(old, m.rows);
    assert.deepEqual([c.updated, c.valuesChanged], [30, 30]);
  }
});

test("#5745 a metre table that only adds an element fills the rows in", () => {
  const m = mergeAssayRows(feet(), metres(10, (r) => ({ ...r, values: { Cu: 200 } })), { replaceOwn: true });
  assert.equal(m.rows.length, 30);
  assert.ok(m.rows.every((r) => r.values.Cu === 200 && r.values.Au > 0));
});

test("#5745 a boundary that really moved is still asked about, and said without float noise", () => {
  const cut = metres().flatMap((r, i) => (i === 6 ? [{ ...r, to: r.from + 1 }, { ...r, from: r.from + 1 }] : [r])), ch = holesWithChangedIntervals(feet(), cut);
  assert.deepEqual(ch.map((h) => [h.hole_id, h.stale, h.example]), [[H, 1, "18.288–21.336 m"]]);
  assert.equal(mergeAssayRows(dropHoleAssays(feet(), ch), cut).rows.length, 31);
});

test("#5745 duplicates: counted, paired and suggested across the two units", () => {
  const a = feet(10, { sample_id: undefined }), b = metres();
  assert.deepEqual(countDuplicateAssayIntervals([...a, ...b]), { exactDuplicates: 30, conflictingIntervals: 0 });
  const d = metres(10, (r) => ({ ...r, sample_type: "Duplicate", values: { Au: r.values.Au * 1.1 } })), p = duplicatePairs([...a, ...d], "Au", eu);
  assert.deepEqual([p.length, p.unmatched], [30, 0]);
  assert.equal(suggestPairs([...a, ...b]).pairs.length, 30);
  const rep = duplicatePairs([...a, ...metres(10, (r) => ({ ...r, values: { Au: 9 } }))], "Au", eu, undefined, { repeatedIntervals: true });
  assert.equal(rep.length, 30);
});

test("#5745 Data QC says duplicate, not overlap", () => {
  const collars = [{ hole_id: H, x: 0, y: 0, z: 0, azimuth: 0, dip: 90, length: 200 }];
  const { issues: seen } = runDataQC({ project: { epsg: 26910, crsSet: true }, collars, survey: [], layers: { litho: [{ hole_id: H, from: 0, to: 280 * FT, value: "AND" }, { hole_id: H, from: 0, to: 85.344, value: "AND" }] }, assays: [...feet(), ...metres()], assayElements: [{ symbol: "Au", unit: "ppm" }] });
  const n = (re, cat) => seen.filter((i) => re.test(i.message) && i.category === cat).length, cats = seen.map((i) => i.category);
  assert.equal(n(/^Duplicate assay interval/, "Assays"), 30, [...new Set(cats)].join());
  assert.equal(n(/Overlapping assay/, "Assays"), 0);
  assert.equal(seen.filter((i) => /^Duplicate interval 0–/.test(i.message)).length, 1);
});

test("#5745 two thin samples within a millimetre stay two", () => {
  const thin = [[10.0001, 10.0003, 1], [10.0003, 10.0004, 7]].map(([from, to, v]) => ({ hole_id: H, from, to, values: { Au: v }, source: "assay" }));
  assert.notEqual(ivKey(thin[0]), ivKey(thin[1]));
  assert.equal(mergeAssayRows([thin[0]], [thin[1]]).rows.length, 2);
  assert.equal(mergeAssayRows(thin, thin.map((r) => ({ ...r }))).rows.length, 2);
  assert.equal(countDuplicateAssayIntervals(thin.map((r) => ({ ...r, values: { Au: 1 } }))).exactDuplicates, 0);
  // points (a pXRF shot has no length), 0.2 mm apart
  assert.notEqual(ivKey({ from: 3.2001, to: 3.2001 }), ivKey({ from: 3.2003, to: 3.2003 }));
  assert.equal(ivKey({ from: 280 * FT, to: 280 * FT }), ivKey({ from: 85.344, to: 85.344 }));
});

test("#5745 two samples on one interval in one file stay two, whichever unit the project was read in", () => {
  const two = (k) => [["S-1", 1], ["S-2", 7]].map(([sample_id, v]) => ({ hole_id: H, from: k(270 * FT), to: k(280 * FT), sample_id, values: { Au: v }, source: "assay" })), m = mergeAssayRows(two((v) => v), two(r3));
  assert.deepEqual(m.rows.map((r) => [r.sample_id, r.values.Au]), [["S-1", 1], ["S-2", 7]]);
});

test("#5745 depths read in feet are kept to a millionth of a metre", () => {
  const { rows } = transformImportRows([{ f: "270", t: "280", z: "4101.05" }], { from: "f", to: "t", z: "z" }, { units: { from: "ft", to: "ft", z: "usft" } });
  assert.deepEqual([rows[0].f, rows[0].t], [82.296, 85.344]);
  assert.equal(rows[0].z, 4101.05 * (1200 / 3937), "an elevation is never matched: kept as it was");
  assert.deepEqual([metres6(0.1 + 0.2), metres6(NaN), mm(3.2004), mm(null)], [0.3, NaN, 3.2, null]);
  assert.equal(transformImportRows([{ f: "0.123456789" }], { from: "f" }, { units: "m" }).rows[0].f, "0.123456789", "metres are not touched");
});

test("#5745 the best intercepts CSV of a project saved with long numbers writes millimetres", () => {
  const rows = interceptRows(computeBestIntercepts(feet(), "Au", "ppm", eu, { cutoff: 1, maxInternalDilution: 2, minLength: 2 }), { symbol: "Au", unit: "ppm", elementUnits: eu });
  assert.deepEqual([rows[0].from, rows[0].to], [54.864, 79.248]);
});

test("#5745 a section counts a tube and the bars of the same interval once", () => {
  assert.equal(drawnIntervalCount([{ hole_id: H, from: 0, to: 280 * FT }], { bars: [{ hole_id: H, from: 0, to: 85.344 }] }), 1);
  assert.equal(holeIvKey({ hole_id: H, from: 1, to: 2 }), `${H}|1|2`);
});
