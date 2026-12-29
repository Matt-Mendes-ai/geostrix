// TASKS.csv #4964 — kriging with a drift (a linear trend in elevation, or in x, y and elevation): ordinary kriging bends back to the local mean
// where the samples thin out, while grade that fades with depth needs the gradient carried. GeoStrix fits the drift to the composites by least
// squares, kriges the residuals (their variogram: the Variogram tool's "drift removed" fit, or one fitted to the residuals at run time) and adds
// the drift back at each block. Beyond the composites' range along a drift term the drift is held at the edge, not extrapolated (counted).
// The hole-out check (#4963) scores it against ordinary kriging. Synthetic holes (DH-23-nnn).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitDrift, detrendPoints, DRIFT_TERMS } from "../src/lib/drift.js";
import { estimateBlockModel, crossValidate, newOkCounts } from "../src/lib/estimation.js";

// holes of alternating depth on a 40 m grid, a composite every 2 m; grade rises with depth
const field = (f, { nx = 6, ny = 6 } = {}) => {
  const pts = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const depth = (i + j) % 2 ? 120 : 40;
    for (let d = 1; d < depth; d += 2) { const x = i * 40 + ((i * 7 + j * 3) % 5) * 0.3, y = j * 40 + ((i * 3 + j * 5) % 7) * 0.3, z = 500 - d; pts.push({ hole_id: `DH-23-${String(i * ny + j + 1).padStart(3, "0")}`, x, y, z, value: f(x, y, z), length: 2 }); }
  }
  return pts;
};
const vg = { model: "spherical", nugget: 0.05, sill: 0.4, range: 90 };

test("the drift is the least-squares plane; the residuals of an exact plane are zero; no spread, no drift", () => {
  const pts = field((x, y, z) => 3 + 0.02 * x - 0.01 * y + 0.05 * (500 - z));
  const d = fitDrift(pts, DRIFT_TERMS.xyz);
  assert.ok(Math.abs(d.at(100, 60, 450) - (3 + 2 - 0.6 + 2.5)) < 1e-9);
  assert.ok(detrendPoints(pts, DRIFT_TERMS.xyz).points.every((p) => Math.abs(p.value) < 1e-9));
  assert.equal(fitDrift(pts.map((p) => ({ ...p, z: 10 })), DRIFT_TERMS.z), null);
  assert.equal(fitDrift(pts, DRIFT_TERMS.none), null);
});

test("a grade that rises with depth: the hole-out check scores the elevation drift better than ordinary kriging", () => {
  const pts = field((x, y, z) => 1 + 0.04 * (500 - z) + 0.3 * Math.sin(x / 35) * Math.cos(y / 45));
  const base = { method: "ok", searchRadius: 120, maxSamples: 16, cellSize: { dx: 20, dy: 20, dz: 10 }, variogram: vg };
  const ok = crossValidate(pts, base), uk = crossValidate(pts, { ...base, drift: "z" });
  assert.ok(uk.rmse < 0.7 * ok.rmse, `drift ${uk.rmse} vs ordinary ${ok.rmse}`);
  assert.ok(Math.abs(uk.meanError) < Math.abs(ok.meanError), `bias ${uk.meanError} vs ${ok.meanError}`);
});

test("the block model: the drift is reported, held at the data's edge below the deepest composite, and not used by other methods", () => {
  const pts = field((x, y, z) => 1 + 0.04 * (500 - z));
  const bounds = { xmin: 0, xmax: 220, ymin: 0, ymax: 220, zmin: 340, zmax: 500 };
  const r = estimateBlockModel(pts, { bounds, cellSize: { dx: 20, dy: 20, dz: 10 }, method: "ok", searchRadius: 120, maxSamples: 16, variogram: vg, drift: "z", noReach: true });
  assert.deepEqual(r.drift.terms, ["z"]);
  assert.ok(r.okCounts.driftHeld > 0, "blocks below the deepest composite hold the drift");
  const deep = r.cells.filter((c) => c.z < 380), top = Math.max(...pts.map((p) => p.value));
  assert.ok(deep.length && deep.every((c) => c.value <= top + 1e-9), "never past the data's own range");
  const mid = r.cells.filter((c) => Math.abs(c.z - 455) < 1), expect = 1 + 0.04 * 45;
  // #6052 — but a block never reads above the samples it was made from: the few whose samples all lie higher up are held at the richest of them, and counted
  const off = mid.filter((c) => Math.abs(c.value - expect) >= 0.05);
  assert.ok(off.length <= 0.02 * mid.length && off.every((c) => c.value < expect), `mid-depth blocks follow the gradient (${off.length} of ${mid.length} do not)`);
  assert.ok(r.okCounts.clampedHigh >= off.length && r.okCounts.clampedLow === 0);
  const idw = estimateBlockModel(pts, { bounds, cellSize: { dx: 20, dy: 20, dz: 10 }, method: "idw2", searchRadius: 120, drift: "z", noReach: true });
  assert.equal(idw.drift, undefined);
  assert.equal("driftHeld" in newOkCounts(), false); // the counts of a run with no drift keep their shape
});

test("an automatic variogram is fitted to the residuals", () => {
  const pts = field((x, y, z) => 1 + 0.04 * (500 - z) + 0.3 * Math.sin(x / 35));
  const bounds = { xmin: 0, xmax: 220, ymin: 0, ymax: 220, zmin: 380, zmax: 500 };
  const plain = estimateBlockModel(pts, { bounds, cellSize: { dx: 20, dy: 20, dz: 10 }, method: "ok", searchRadius: 120, noReach: true });
  const dr = estimateBlockModel(pts, { bounds, cellSize: { dx: 20, dy: 20, dz: 10 }, method: "ok", searchRadius: 120, drift: "z", noReach: true });
  assert.ok(dr.variogram.sill < 0.5 * plain.variogram.sill, `residual sill ${dr.variogram.sill} vs ${plain.variogram.sill}`);
});

test("wired: the dialog sends the drift, records it, and the Variogram tool can remove it", () => {
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.match(m, /\.\.\.\(method === "ok" && drift !== "none" \? \{ drift \} : \{\}\)/);
  assert.match(m, /<select value=\{drift\} onChange=\{\(e\) => setDrift\(e\.target\.value\)\}[^\n]*DRIFTS\.map/);
  const v = readFileSync(new URL("../src/components/VariogramModal.jsx", import.meta.url), "utf8");
  assert.match(v, /detrendPoints\(/);
  assert.match(v, /<DriftSelect value=\{drift\}/);
});

test("a residual variogram sent from the Variogram tool opens the Estimation dialog on its drift, also past a dialog closed meanwhile", async () => {
  const { sendVariogramToEstimation, storeEstimateSettings, lastEstimateSettings, estimateSettingsKey } = await import("../src/lib/estimateMemory.js");
  const key = estimateSettingsKey("p4964");
  const fit = { symbol: "Au", model: "spherical", nugget: 0.01, sill: 0.2, range: 60, from: "test" };
  assert.equal(sendVariogramToEstimation("p4964", { ...fit, drift: "z" }).drift, "z");
  const s = storeEstimateSettings(key, { symbol: "Cu", method: "idw2", drift: "none", handoffSeq: 0 }); // a dialog on another element closed
  assert.equal(s.drift, "z");
  assert.equal(sendVariogramToEstimation("p4964", fit).drift, "none"); // a plain variogram: no drift
  lastEstimateSettings.delete(key);
});
