// TASKS.csv #4840 — the layer-cake drew a fault as a grid over its plane, kept the triangles whose centre was in the box and clamped each
// corner to the box one coordinate at a time, which moved corners off the plane (1.0 m on a fault dipping 60 toward 45 through a 100 m cube)
// and left ragged edges. The plane's own intersection with the box is now cut out of the grid: every vertex is on the plane and in the box,
// and the triangles cover exactly that polygon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const EXT = [0, 100, 0, 100, 0, 100];
const unit = { meshName: "Top", points: [[10, 10], [90, 10], [10, 90], [90, 90]].map(([x, y], i) => ({ x, y, z: 60, hole_id: `DH-23-00${i}` })) };
const meshOf = (fault) => layerCake([unit], EXT, [4, 4, 4], { maxNodes: 8, faults: [fault] }).surfaces.find((s) => s.name === fault.meshName);
const pole = (dip, az) => { const d = (dip * Math.PI) / 180, a = (az * Math.PI) / 180; return [Math.sin(d) * Math.sin(a), Math.sin(d) * Math.cos(a), Math.cos(d)]; };
const check = (m, c, n, area = null) => {
  const used = new Set(m.faces.flat());
  assert.ok(used.size >= 3);
  let worst = 0;
  for (const i of used) {
    const v = m.vertices[i];
    for (let a = 0; a < 3; a++) assert.ok(v[a] >= EXT[2 * a] - 1e-6 && v[a] <= EXT[2 * a + 1] + 1e-6, JSON.stringify(v));
    worst = Math.max(worst, Math.abs((v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2]));
  }
  assert.ok(worst < 1e-6, `off the plane by ${worst} m`);
  if (area != null) {
    let s = 0;
    for (const [a, b, d] of m.faces) {
      const p = m.vertices[a], q = m.vertices[b], r = m.vertices[d], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    }
    assert.ok(Math.abs(s - area) < 1e-6 * area, `area ${s} vs ${area}`);
  }
};

test("an oblique fault through the centre: every vertex on its plane and in the box", () => {
  const f = { meshName: "F oblique", points: [{ x: 50, y: 50, z: 50 }], orientations: [{ dip: 60, azimuth: 45 }] };
  check(meshOf(f), [50, 50, 50], pole(60, 45));
});

test("a vertical fault and a 45 degree fault cover their exact sections of the box", () => {
  check(meshOf({ meshName: "F vertical", points: [{ x: 50, y: 30, z: 50 }], orientations: [{ dip: 90, azimuth: 90 }] }), [50, 30, 50], pole(90, 90), 100 * 100);
  check(meshOf({ meshName: "F 45", points: [{ x: 50, y: 50, z: 50 }], orientations: [{ dip: 45, azimuth: 90 }] }), [50, 50, 50], pole(45, 90), 100 * 100 * Math.SQRT2);
});

test("a fault that only clips a corner of the box: a small triangle, exact", () => {
  // the plane x + y + z = 270 cuts the corner (100, 100, 100) off: an equilateral triangle with corners 30 m from it along each edge
  const n = [1, 1, 1].map((v) => v / Math.sqrt(3)), dip = (Math.acos(n[2]) * 180) / Math.PI;
  check(meshOf({ meshName: "F corner", points: [{ x: 90, y: 90, z: 90 }], orientations: [{ dip, azimuth: 45 }] }), [90, 90, 90], n, (Math.sqrt(3) / 4) * (30 * Math.SQRT2) ** 2);
});
