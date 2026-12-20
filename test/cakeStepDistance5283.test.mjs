// TASKS.csv #5283 (found in #5282) — a fault block with too few picks takes its anchor from the next block, moved by the step measured at its
// own picks: each pick minus the next block's top there (#5265). That top is read where the sparse block's picks are, which can be far
// from the next block's own picks; on a folded pile 300 m out its relief read as throw. The report now carries that distance (distM, in
// plan, the median over the picks the step was measured at) and the notice says it. Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { layerCake } from "../src/lib/layerCake.js";
import { median } from "../src/lib/arrayStats.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
// #5265's case: a normal fault striking north (x = 1000 at z = 400, dipping 70 east), the east side 40 m down; two tops dipping gently
// north. The west is drilled every 200 m (x 100 to 900); the east has only the holes given
const T = 40, fx = (z) => 1000 + (400 - z) / Math.tan(70 * D), lvl = (z0, y) => z0 - 0.02 * y;
function sparseCase(east) {
  const pts = [[], []];
  for (let x = 100; x < 1000; x += 200) for (let y = 100; y < 2000; y += 200) [300, 250].forEach((z0, k) => { if (x < fx(lvl(z0, y))) pts[k].push({ x, y, z: lvl(z0, y), hole_id: `DH-W-${x}-${y}` }); });
  for (const [x, y] of east) [300, 250].forEach((z0, k) => pts[k].push({ x, y, z: lvl(z0, y) - T, hole_id: `DH-E-${x}-${y}` }));
  const specs = [{ meshName: "Top of B", points: pts[0], orientations: [] }, { meshName: "Top of C", points: pts[1], orientations: [] }];
  const ev = Array.from({ length: 21 }, (_, i) => i * 100).map((y) => ({ x: fx(380), y, z: 380 }));
  const fault = { meshName: "Fault A", points: ev, orientations: [{ ...ev[10], dip: 70, azimuth: 90, polarity: 1 }] };
  return layerCake(specs, box, [40, 40, 20], { faults: [fault] });
}

test("#5283 a moved anchor reports how far its step was measured from the next block's picks", () => {
  // east holes 250 and 300 m from the nearest west hole (900, y), and 500 m from it
  for (const [east, want] of [[[[1150, 700], [1200, 1300]], median([250, 300, 250, 300])], [[[1400, 700], [1400, 1300]], 500]]) {
    const r = sparseCase(east);
    assert.ok(!r.error, r.error);
    const moved = r.report.blocks.fromAll.filter((f) => f.from);
    assert.ok(moved.length >= 1, JSON.stringify(r.report.blocks.fromAll));
    for (const f of moved) {
      assert.equal(f.distM, Math.round(want), JSON.stringify(f));
      assert.ok(Math.abs(f.stepM + T) < 3, JSON.stringify(f)); // the step itself as before (#5265)
    }
  }
});

test("#5283 the notice gives each move's step with its distance", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /tr\("\{step\} m, measured \{dist\} m from the next block's picks", \{ step: Math\.abs\(f\.stepM\), dist: f\.distM \}\)/);
});
