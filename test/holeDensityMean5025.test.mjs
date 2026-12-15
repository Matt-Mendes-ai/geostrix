// TASKS.csv #5025 (Codex audit 34, GS-371) — a hole's mean of density-weighted intercepts is weighted by their mass, not their length
import test from "node:test";
import assert from "node:assert/strict";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { holeTotals, holeExtraMeans } from "../src/lib/accumulation.js";
import { holeTotalRows } from "../src/lib/drillReportExport.js";
import { row, units, near } from "./helpers/interceptRef.mjs";

const rows = [row("H1", 0, 1, 2), row("H1", 5, 6, 8)];
const run = (rho) => computeBestIntercepts(rows, "Au", "ppm", units, { cutoff: 1, densityAt: (h, from) => rho[from] ?? null });

test("#5025 2 g/t at 2 t/m3 and 8 g/t at 4 t/m3 average 6, and grade x length stays 10", () => {
  const [h] = holeTotals(run({ 0: 2, 5: 4 }));
  assert.ok(near(h.meanGrade, 6), String(h.meanGrade));
  assert.ok(near(h.gt, 10) && near(h.sampledM, 2));
  assert.equal(h.weighting, "density");
});

test("#5025 equal densities, one missing, none", () => {
  assert.ok(near(holeTotals(run({ 0: 3, 5: 3 }))[0].meanGrade, 5));
  const [one] = holeTotals(run({ 0: 2 })); // the other intercept takes the hole's mean density
  assert.ok(near(one.meanGrade, 5) && one.weighting === "density");
  const [none] = holeTotals(run({}));
  assert.ok(near(none.meanGrade, 5) && none.weighting === "length");
});

test("#5025 the 'Also show' means are weighted by mass too", () => {
  const list = run({ 0: 2, 5: 4 }).map((r) => ({ ...r, extras: { Ag: r.from === 0 ? 1 : 4 } }));
  assert.ok(near(holeExtraMeans(list, ["Ag"]).get("H1").Ag, 3));
});

test("#5025 the per-hole file says how each hole was weighted", () => {
  const holes = [...holeTotals(run({ 0: 2, 5: 4 })), ...holeTotals(run({}))];
  const out = holeTotalRows(holes, { symbol: "Au", dispUnit: "g_t", weighted: true });
  assert.deepEqual(out.map((r) => r.grade_weighting), ["length x density", "length (no density here)"]);
});
