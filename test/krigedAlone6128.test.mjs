// TASKS.csv #6128 (Codex, spatial review of 0.2.49) — a composite whose kriging system has no unique solution is estimated by inverse distance; the hole-out check kept the value and
// called the score kriging's. It now says how many, and the error of the kriged alone. Nothing new where none fell back. Made-up points only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crossValidate } from "../src/lib/estimation.js";
import { crossValRows, crossValStats, holeOutLine, holeOutRecord, krigedAlone, krigedLine } from "../src/lib/crossValRows.js";

const line = [[0, 5], [10, 1], [10, 1], [25, 10], [45, 6]].map(([x, value], i) => ({ x, y: 0, z: 0, value, hole_id: `H${i}`, length: 2 })); // two holes at 10 m: the same point twice
const ok = { method: "ok", searchRadius: 100, minSamples: 1, maxSamples: 16, minHoles: 1, cellSize: { dx: 5, dy: 5, dz: 5 }, variogram: { model: "spherical", nugget: 0, sill: 10, range: 50 } };
const rmse = (l) => Math.sqrt(l.reduce((s, [a, e]) => s + (a - e) ** 2, 0) / l.length);

test("Codex's five points: the first hole's estimate is inverse distance's, and the check says so", () => {
  const r = crossValidate(line, ok), i = r.holeIds.indexOf("H0");
  assert.ok(Math.abs(r.estimate[i] - 1.763522575) < 1e-8, String(r.estimate[i])); assert.equal(r.n, 5); assert.ok(Math.abs(r.rmse - 3.674) < 1e-3);
  assert.equal(r.how[i], 2);
  const q = krigedAlone(r); assert.equal(q.kriged + q.exact + q.idw, r.n); assert.ok(q.idw >= 1);
  assert.equal(q.exact, 2); // each of the two at 10 m has the other
  const alone = [...r.how].map((h, k) => [h, r.actual[k], r.estimate[k]]).filter(([h]) => h === 0).map(([, a, e]) => [a, e]);
  assert.equal(q.rmse, alone.length ? rmse(alone) : null);
});

test("the figures are the ones they were; nothing new when every system is solved, or with another method", () => {
  const apart = line.filter((_, i) => i !== 2), r = crossValidate(apart, ok), idw = crossValidate(line, { ...ok, method: "idw2", variogram: null });
  for (const x of [r, idw]) { assert.equal("how" in x, false); assert.equal(krigedAlone(x), null); assert.equal("by" in holeOutRecord({ opts: ok }, { ...x, averageRmse: 1 }), false); assert.equal("estimated_by" in crossValRows(x)[0], false); }
  assert.doesNotMatch(holeOutLine(holeOutRecord({ opts: ok }, { ...r, averageRmse: 1 })), /inverse distance/);
});

test("the CSV names each composite's way, the record keeps the counts, the exports' line has both", () => {
  const r = crossValidate(line, ok), rows = crossValRows(r, { symbol: "Zn" }), q = krigedAlone(r);
  assert.equal(rows.filter((x) => /^inverse distance/.test(x.estimated_by)).length, q.idw); assert.equal(rows.filter((x) => x.estimated_by === "kriging").length, q.kriged);
  const k = holeOutRecord({ opts: ok }, { ...r, ...crossValStats(r.actual, r.estimate), averageRmse: 1 }, { element: "Zn", unit: "%" });
  assert.deepEqual(k.by, q); assert.equal(k.rmse, r.rmse); assert.ok(holeOutLine(k).includes(krigedLine(q, (v) => String(Number(v.toPrecision(4))))));
  assert.deepEqual(JSON.parse(JSON.stringify(k)), k, "it goes into the project file as it is");
});

test("the error of the kriged alone is worked out from the values as shown (a log10 run is turned back first); none kriged: no error", () => {
  const r = { n: 3, how: Uint8Array.from([0, 2, 0]), actual: [1, 5, 2], estimate: [2, 9, 4] };
  assert.equal(krigedAlone(r).rmse, Math.sqrt((1 + 4) / 2));
  const none = krigedAlone({ ...r, how: Uint8Array.from([1, 2, 2]) }); assert.deepEqual(none, { kriged: 0, exact: 1, idw: 2, rmse: null }); assert.doesNotMatch(krigedLine(none, String), /RMSE/);
  const c = readFileSync(new URL("../src/components/GradeEstimationCrossVal.jsx", import.meta.url), "utf8");
  assert.ok(c.indexOf("a[i] = run.back(a[i])") < c.indexOf("setState({ refitted, result })")); assert.match(c, /const r = state\?\.result, by = krigedAlone\(r\)/); assert.match(c, /by && \[tr\("Inverse distance"\)/);
});
