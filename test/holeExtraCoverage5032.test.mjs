// TASKS.csv #5032 (Codex audit 34, GS-378) — a hole's mean of an 'Also show' element weighs each intercept by the metres assayed for that element
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeRangeAverager } from "../src/lib/geochem.js";
import { holeExtraMeans, holeExtraCoverage } from "../src/lib/accumulation.js";
import { holeTotalRows } from "../src/lib/drillReportExport.js";
import { row, units, near } from "./helpers/interceptRef.mjs";

// gold 0-10 m and 20-21 m; silver 10 ppm over 1 m of the first, 0 over the whole of the second
const assays = [row("H1", 0, 1, 3), row("H1", 1, 10, 3), row("H1", 20, 21, 3)];
assays[0].values.Ag = 10; assays[2].values.Ag = 0;
const avg = makeRangeAverager(assays, units);
const hits = [[0, 10], [20, 21]].map(([from, to]) => {
  const d = avg.detail("H1", from, to, "Ag", "ppm");
  return { hole_id: "H1", from, to, length: to - from, extras: { Ag: d.value }, extraM: { Ag: d.covered } };
});

test("#5032 the averager says how many metres it measured", () => {
  assert.deepEqual(avg.detail("H1", 0, 10, "Ag", "ppm"), { value: 10, covered: 1 });
  assert.equal(avg.detail("H1", 1, 10, "Ag", "ppm"), null);
  assert.equal(avg("H1", 0, 10, "Ag", "ppm"), 10);
});

test("#5032 one metre of 10 and one of 0 average 5, not 9.09", () => {
  assert.ok(near(holeExtraMeans(hits, ["Ag"]).get("H1").Ag, 5));
  assert.equal(holeExtraCoverage(hits, ["Ag"]).get("H1").Ag, 2);
});

test("#5032 fully assayed intercepts weigh by their lengths as before", () => {
  const full = [{ hole_id: "H", length: 2, extras: { Ag: 10 }, extraM: { Ag: 2 } }, { hole_id: "H", length: 6, extras: { Ag: 2 }, extraM: { Ag: 6 } }];
  assert.ok(near(holeExtraMeans(full, ["Ag"]).get("H").Ag, 4));
});

test("#5032 the per-hole file gives the assayed metres beside the mean", () => {
  const [out] = holeTotalRows([{ hole_id: "H1", intercepts: 2, thicknessM: 11, gt: 33, meanGrade: 3, extras: { Ag: 5 }, extraM: { Ag: 2 } }], { symbol: "Au", dispUnit: "g_t", extraSymbols: ["Ag"] });
  assert.deepEqual([out.avg_Ag_ppm, out.Ag_assayed_m], [5, 2]);
  const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(s, /extraM: cov\.get\(h\.hole_id\)/);
});
