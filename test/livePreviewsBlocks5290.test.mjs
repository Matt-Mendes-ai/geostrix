// TASKS.csv #5290 (A) — the Grade estimation dialog's Blocks step previews the blocks the run will fill, in plan (the reach count's own mask, no job of its
// own), and the one Preview slot (StepPreview, in StepDialog.jsx) of StepDialog and of the Grade shell pane's preview. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planFootprint, reachSummary } from "../src/lib/blockReach.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("A: the plan footprint of a reach mask, aggregated over a column cap; the reach summary returns it only when asked", () => {
  const g = { nx: 4, ny: 3, nz: 2, dx: 10, dy: 20 }, mask = new Uint8Array(24);
  mask[1 + 4 * 0 + 12 * 1] = 1; mask[3 + 4 * 2] = 1; // (1, 0) on the second level, (3, 2) on the first
  const f = planFootprint(mask, g, { xmin: 100, ymin: 200 });
  assert.deepEqual([f.x0, f.y0, f.dx, f.dy, f.nx, f.ny, [...f.values]], [100, 200, 10, 20, 4, 3, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]]);
  const f2 = planFootprint(mask, g, { xmin: 0, ymin: 0 }, 4); // 12 columns over a cap of 4: 2 x 2 at a time
  assert.deepEqual([f2.nx, f2.ny, f2.dx, f2.dy, [...f2.values]], [2, 2, 20, 40, [1, 0, 0, 1]]);
  const traces = [[{ x: 50, y: 50, z: 100 }, { x: 50, y: 50, z: 0 }]], bounds = { xmin: 0, xmax: 200, ymin: 0, ymax: 100, zmin: 0, zmax: 100 };
  const args = { traces, bounds, cell3: { dx: 10, dy: 10, dz: 10 }, radius: 25, budget: 1e6, from: 10 };
  assert.equal(reachSummary(args).footprint, null);
  const r = reachSummary({ ...args, footprint: true });
  assert.equal(r.footprint.nx * r.footprint.ny, 20 * 10);
  const on = [...r.footprint.values].reduce((s, v) => s + v, 0);
  assert.ok(on > 0 && on < 200 && on <= r.reach, `${on} columns`);
  assert.equal(r.footprint.values[5 + 20 * 5], 1); // the column of the hole
  assert.equal(r.footprint.values[19 + 20 * 9], 0); // a far corner
});

test("wiring (A): the Blocks step's preview, the count's request only, one Preview slot, lazy", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /: reachState\?\.footprint && \{ raster: \{ \.\.\.reachState\.footprint, mode: "mask" \}, stale: reachPending \};/); // #5779: in the one window, before a run
  assert.match(m, /<PreviewPlan bounds=\{bounds\} raster=\{plan\.raster\} traces=\{plan\.along \? null : traceBounds\?\.traces\} outline=\{plan\.outline\} along=\{plan\.along\} stale=\{plan\.stale\}/);
  assert.match(m, /reachClient\.current\.request\(\{ \.\.\.reachArgs, footprint: true \/\* #5290/); // the count's request only, not the cell-fit's
  // one Preview slot for dialogs and panes: tagged Approximate, Cancel only where a job can be stopped
  const dlg = src("components/StepDialog.jsx"), slot = dlg.slice(dlg.indexOf("export function StepPreview"), dlg.indexOf("export const stepDialogStyles"));
  assert.match(slot, /<span>\{tr\("Approximate"\)\}<\/span>/);
  assert.match(slot, /\{preview\.stale && preview\.onCancel && <button/);
  assert.match(dlg, /<StepPreview preview=\{step\.preview\}/);
  for (const f of ["components/PreviewPlan.jsx"]) {
    for (const eager of ["App.jsx", "main.jsx", "lib/store.jsx", "modules/viewer/ModellingSidebar.jsx", "modules/viewer/ModellingToolPart.jsx", "modules/viewer/ModellingModelPart.jsx", "modules/ViewerModule.jsx"]) assert.doesNotMatch(src(eager), new RegExp(f.split("/").pop().replace(/\./g, "\\.")), `${eager} imports ${f}`);
  }
});
