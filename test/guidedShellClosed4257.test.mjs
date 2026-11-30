// TASKS.csv #4257 (Kendal review, #4230's follow-up) — the guided Grade model's shell stopped where the estimate ran out (an open surface, no volume). The
// build now closes it there, as the pane's 'Close shell artificially' does: no extra blocks and no second run. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { marchingCubes } from "../src/lib/marchingCubes.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";

// a 10 x 10 x 10 grid: grade above the cut-off in a block that runs into the grid's edge on one side and into unestimated (NaN) cells on another
function grid() {
  const n = 10, v = new Float64Array(n * n * n);
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = i + n * (j + n * k);
    v[at] = i >= 6 ? NaN : i <= 3 && j >= 2 && j <= 7 && k >= 2 && k <= 7 ? 5 : 0.1; // i = 0: the edge; i >= 6: the search ran out; the body reaches both
    if (i === 4 || i === 5) v[at] = j >= 2 && j <= 7 && k >= 2 && k <= 7 ? 5 : 0.1;
  }
  return { v, n };
}
const geo = (mc) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(mc.vertices.flat(), 3)); g.setIndex(mc.faces.flat()); return g; };

test("#4257 a body cut by the grid's edge and by unestimated cells: open when skipped, closed with a volume when closed outside", () => {
  const { v, n } = grid();
  const open = computeMeshVolume(geo(marchingCubes(v, n, n, n, 1, { spacing: { x: 10, y: 10, z: 10 }, noData: "skip" })));
  const closed = computeMeshVolume(geo(marchingCubes(v, n, n, n, 1, { spacing: { x: 10, y: 10, z: 10 }, noData: "outside" })));
  assert.equal(open.watertight, false);
  assert.equal(closed.watertight, true);
  assert.ok(closed.volumeM3 > 0);
});

test("#4257 the guided build asks the run to close the shell and waits until it is set", () => {
  let close = false;
  const now = ["Cu", 240, 25, "", 200, 2];
  const api = { numeric: { now, set: now.map(() => () => {}) }, closeShell: { get now() { return close; }, set: (x) => { close = x; } } };
  const v = { list: now };
  assert.equal(GRADE.ready(api, v), false, "not ready while the shell would stay open");
  GRADE.prepare(api, v);
  assert.equal(close, true);
  assert.equal(GRADE.ready(api, v), true);
  assert.equal(GRADE.ready({ numeric: api.numeric }, v), true, "an api without the switch still runs");
  assert.match(readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), /closeShell: \{ now: numericCloseShell, set: setNumericCloseShell \}/);
});
