// TASKS.csv #5282 (found in the #5266 re-score) — a layer-cake unit's thickness is a spline through its thickness picks, and past the picks
// it ran on along their trend: on the folded and faulted case LST was 25-38 m at the holes and 77 m (median) to 446 m more than 400 m out, so
// LST and ARG came out at about twice their volume. Past the data a thickness above the picks' median now eases back to it and is never
// above the thickest pick; inside the data, and below the median (a unit thinning out, #5235 / #5237), the spline as before. Made-up holes
// and units only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, gridAt } from "../src/lib/layerCake.js";

// 5 x 5 vertical holes 100 m apart over [0, 400]^2; three tops of a folded pile (axis north, wavelength 800 m, amplitude 60 m); each unit
// 40 m thick with a few metres of logging scatter, and 6 m more in the east holes (a swell of the data at its edge, not of the unit)
const holes = [];
for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: 100 * i, y: 100 * j });
const zA = (x) => 300 + 60 * Math.sin((2 * Math.PI * x) / 800);
const th = (h, k) => 40 + 4 * Math.sin(1.3 * h.x + 0.7 * h.y + 2.1 * k) + (h.x >= 400 ? 6 : 0);
const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
const zB = (h) => zA(h.x) - th(h, 0), zC = (h) => zB(h) - th(h, 1);
const specs = [{ meshName: "UA", points: at((h) => zA(h.x)) }, { meshName: "UB", points: at(zB) }, { meshName: "UC", points: at(zC) }];
const EXT = [-800, 1200, -800, 1200, -200, 500], RES = [100, 100, 35];
const thickAt = (r, k, x, y) => gridAt(r.slabs.tops[k], r.grid, x, y) - gridAt(r.slabs.tops[k + 1], r.grid, x, y);
// points 300-700 m past the drilled square, on every side and corner
const FAR = [[-700, 200], [1100, 200], [200, -700], [200, 1100], [1100, 1100], [-700, -700], [-700, 1100], [1100, -700], [900, 600], [-400, 200], [700, 200]];

test("#5282 past the picks no unit is thicker than its thickest pick", () => {
  const r = layerCake(specs, EXT, RES);
  assert.ok(!r.error, r.error);
  for (const k of [0, 1]) {
    const hi = Math.max(...holes.map((h) => th(h, k)));
    for (const [x, y] of FAR) {
      const t = thickAt(r, k, x, y);
      assert.ok(t <= hi + 0.5, `unit ${specs[k].meshName} at (${x}, ${y}): ${t.toFixed(1)} m, the thickest pick ${hi.toFixed(1)} m`);
    }
  }
});

test("#5282 inside the data the thickness still passes through the picks", () => {
  const r = layerCake(specs, EXT, RES);
  for (const k of [0, 1]) for (const h of holes) {
    const t = thickAt(r, k, h.x, h.y);
    assert.ok(Math.abs(t - th(h, k)) < 0.5, `unit ${specs[k].meshName} in ${h.id}: ${t.toFixed(2)} m, logged ${th(h, k).toFixed(2)} m`);
  }
});

test("#5282 the cap itself: unchanged inside and below the median, eased to the median far out, never above the thickest pick", async () => {
  const { capPastPicks, pickSpacing, hullOf, hullDistance } = await import("../src/lib/thicknessCap.js");
  const obs = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) obs.push({ x: 100 * i, y: 100 * j, v: 10 + i + j }); // median 12, thickest 14
  assert.equal(pickSpacing(obs.map((o) => [o.x, o.y])), 100);
  assert.deepEqual(hullOf([[0, 0], [100, 0], [200, 0]]), [[0, 0], [200, 0]]); // in a line: its ends
  assert.equal(hullDistance(hullOf(obs.map((o) => [o.x, o.y])), 100, 100), 0);
  assert.equal(hullDistance(hullOf(obs.map((o) => [o.x, o.y])), 500, 100), 300);
  const up = capPastPicks(obs, (x) => 10 + x / 10), down = capPastPicks(obs, (x) => 20 - x / 10);
  assert.equal(up(150, 100), 25); // inside the picks
  assert.equal(up(240, 100), 34); // within half the spacing past them
  assert.equal(up(400, 100), 14); // past it: capped at the thickest pick
  assert.ok(Math.abs(up(2000, 100) - 12) < 1e-9); // far out: the median
  assert.ok(Math.abs(down(-2000, 100) - 12) < 1e-9); // the thickening side of a thinning field: 220 there, eased to the median
  assert.equal(down(4000, 100), -380); // below the median: as the field (a unit thinning out)
  assert.equal(capPastPicks(obs.slice(0, 2), up), up); // too few picks: the field itself
});
