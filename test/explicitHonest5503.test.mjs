// TASKS.csv #5503 / #5506 (Codex geology review) — 'Follow the terrain' leaves picks above the ground out of the fit and says what the final
// surface does; of two stacked picks the upper is kept, whatever the order. Made-up flat ground.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fitExplicitSurface } from "../src/lib/explicitSurface.js";

const ground = () => 0;
const C = [[0, 0, -10], [0, 100, -30], [100, 0, -30], [100, 100, -10]].map(([x, y, z]) => ({ x, y, z, src: "pick" }));
const fit = (pts, follow = true) => fitExplicitSurface(pts, { follow, groundAt: follow ? ground : null, frame: "map", margin: 0, resolution: 20 });
const mid = { x: 50, y: 50, src: "pick" };

test("a pick above the ground does not move the surface", () => {
  const clean = fit(C);
  for (const z of [2, 50]) {
    const res = fit([...C, { ...mid, z }]);
    assert.deepEqual(res.positions, clean.positions, `${z} m above`);
    assert.equal(res.leftOut, 1);
    assert.equal(res.above.length, 1);
    assert.ok(res.maxOffM < 1e-9);
  }
  assert.equal(clean.leftOut, 0);
  assert.equal(fit([...C, { ...mid, z: 0.4 }]).leftOut, 0, "within 0.5 m counts");
});

test("fewer than 3 picks at or under the ground: refused, saying why", () => {
  assert.throws(() => fit(C.map((p) => ({ ...p, z: -p.z }))), /4 inputs lie above ground/);
  assert.throws(() => fit([C[0], C[1], { ...mid, z: 5 }]), /1 inputs lie above ground/);
});

test("of two stacked picks the upper is kept in either order, and named", () => {
  const a = { ...mid, z: -10, hole: "up" }, b = { ...mid, z: -40, hole: "down" };
  for (const follow of [false, true]) for (const two of [[a, b], [b, a]]) {
    const res = fit([...C, ...two], follow);
    assert.deepEqual(res.stacked.map((s) => [s.kept.hole, s.out.hole]), [["up", "down"]]);
    assert.equal(res.leftOut, 1);
  }
});

test("the export says 'exactly through every input' only when it is", () => {
  const src = fs.readFileSync(new URL("../src/lib/meshExport.js", import.meta.url), "utf8");
  assert.match(src, /if \(q\.picksLeftOut \|\| q\.maxOffPicksM\) out\.push/);
  assert.match(src, /"picksLeftOut", "maxOffPicksM", "heldPct"\]/);
});
