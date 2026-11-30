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

// Main's rule: a wall over a fifth of the shell's vertices or area withholds the volume, in the guided card and the pane's Result; below it the volume is printed
const closedBox = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 300, 0, 0, 0, 300, 0, 0, 0, 300], 3)); g.setIndex([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]); return g; }; // a closed tetrahedron
test("#4257 a shell mostly closed at the search radius gets no volume; a little wall keeps it", async () => {
  const { volumeWithheld, WALL_WITHHOLD, shellResult } = await import("../src/lib/paneSteps.js");
  assert.equal(WALL_WITHHOLD, 0.2);
  assert.equal(volumeWithheld({ closure: "artificial", params: { wallShare: 0.22 } }), true, "just over a fifth");
  const big = { id: "a", name: "Cu > 240 ppm shell", closure: "artificial", params: { wallShare: 0.4 } };
  const small = { id: "b", name: "Cu > 240 ppm shell (2)", closure: "artificial", params: { wallShare: 0.1 } };
  assert.equal(volumeWithheld(big), true);
  assert.equal(volumeWithheld(small), false);
  assert.equal(volumeWithheld({ closure: "natural", params: { wallShare: 0.9 } }), false);
  assert.equal(volumeWithheld({ closure: "artificial", params: {} }), false, "an older shell with no record keeps its volume");
  const r = shellResult(big, { volumeM3: 1e6, watertight: true });
  assert.equal(r.withheld, true);
  assert.equal(r.volumeM3, null);
  assert.equal(shellResult(small, { volumeM3: 1e6, watertight: true }).volumeM3, 1e6);
  const api = (geo) => ({ meshOf: () => ({ geometry: geo }), numeric: { now: ["Cu", 240, 25, "", 200, 2] } });
  const held = GRADE.result([big], {}, api(closedBox()));
  assert.ok(held.includes("Closed at the search radius: no volume."), JSON.stringify(held));
  assert.ok(!held.some((l) => /m³ above the cut-off|Part of this shell is closed/.test(l)), JSON.stringify(held));
  const kept = GRADE.result([small], {}, api(closedBox()));
  assert.ok(kept.some((l) => /m³ above the cut-off/.test(l)) && kept.some((l) => /Part of this shell is closed at the search radius/.test(l)), JSON.stringify(kept));
  const pane = readFileSync(new URL("../src/modules/viewer/panes/GradeShellPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /value: res\.withheld \? tr\("Withheld"\)/);
  assert.match(pane, /title: res\.withheld \? tr\("Closed at the search radius: no volume\."\)/);
  assert.match(readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"), /closure === "artificial" && !anyEnv \? \{ wallShare: \+\(mc\.closingVertices \/ Math\.max\(1, mc\.vertices\.length\)\)\.toFixed\(3\), \.\.\.\(mc\.area > 0 \? \{ wallAreaShare: \+\(mc\.wallArea \/ mc\.area\)\.toFixed\(3\) \} : \{\}\) \}/);
});

test("#4257 the wall's share by area: a face counts by its share of wall vertices; the larger of the two shares decides", async () => {
  const { v, n } = grid();
  const mc = marchingCubes(v, n, n, n, 1, { spacing: { x: 10, y: 10, z: 10 }, noData: "outside" });
  assert.ok(mc.area > 0 && mc.wallArea > 0 && mc.wallArea < mc.area, JSON.stringify({ area: mc.area, wall: mc.wallArea }));
  assert.equal(marchingCubes(v, n, n, n, 1, { spacing: { x: 10, y: 10, z: 10 }, noData: "skip" }).wallArea, 0);
  const { volumeWithheld } = await import("../src/lib/paneSteps.js");
  assert.equal(volumeWithheld({ closure: "artificial", params: { wallShare: 0.2, wallAreaShare: 0.3 } }), true);
  assert.equal(volumeWithheld({ closure: "artificial", params: { wallShare: 0.2, wallAreaShare: 0.2 } }), false);
});
