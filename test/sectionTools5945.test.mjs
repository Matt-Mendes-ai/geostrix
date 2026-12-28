// TASKS.csv #5945 — StrixViewer's 3D slice: the small plan of the holes in the panel shows what the slice's own read-out says. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import { buildStore } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { slabOnPlan } from "./src/modules/viewer/SectionTools.jsx"; export { planFrame } from "./src/components/HolesPlan.jsx"; export { slabSummary } from "./src/lib/viewer/slicePlace.js";`);

test("the 3D slice's plan draws dark the holes its own read-out counts", () => {
  const holes = [0, 40, 80, 120, 160, 200].map((x) => ({ hole_id: `H${x}`, wx: [1000 + x, 1010 + x], wy: [5000, 5060], wz: [300, 200] })), o = { x: 1000, y: 5000, z: 0 };
  const traces = holes.map((t) => ({ pts: t.wx.map((x, i) => ({ x: x - o.x, y: t.wz[i], z: o.y - t.wy[i] })) })), ext = { x0: 0, x1: 210, y0: 200, y1: 300, z0: -60, z1: 0 };
  for (const azimuth of [0, 30, 90, 145]) for (const pos of [0.2, 0.5, 0.8]) { const s = { on: true, mode: "vertical", azimuth, pos, thickness: 50 }; assert.equal(holes.filter(B.slabOnPlan(s, ext, o).lit).length, B.slabSummary(traces, ext, s, o).holes, `${azimuth} ${pos}`); }
  const f = B.planFrame(holes); for (const t of holes) assert.ok(f.X(t.wx[0]) > 0 && f.X(t.wx[1]) < f.W && f.Y(t.wy[1]) > 0 && f.Y(t.wy[0]) < f.H);
  assert.equal(B.planFrame([]), null);
});
