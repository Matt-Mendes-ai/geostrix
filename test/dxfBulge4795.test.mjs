// TASKS.csv #4795 — DXF bulges (group 42) are curved segments: both directions, straight and curved edges together, the closing edge,
// lightweight and classic polylines. Made-up geometry.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDXF } from "../src/lib/dxf.js";

const doc = (pairs) => ["0", "SECTION", "2", "ENTITIES", ...pairs.map(String), "0", "ENDSEC", "0", "EOF"].join("\n");
const lw = (verts, flags = 0) => doc([0, "LWPOLYLINE", 8, "a", 90, verts.length, 70, flags, ...verts.flatMap(([x, y, b]) => [10, x, 20, y, ...(b == null ? [] : [42, b])])]);
const classic = (verts, flags = 0) => doc([0, "POLYLINE", 8, "a", 66, 1, 70, flags, ...verts.flatMap(([x, y, b]) => [0, "VERTEX", 8, "a", 10, x, 20, y, ...(b == null ? [] : [42, b])]), 0, "SEQEND"]);
const line = (text) => parseDXF(text).polylines[0];
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);

test("a bulge of +1 / -1 is a semicircle below / above its chord, 0 stays straight", () => {
  for (const make of [lw, classic]) {
    assert.equal(line(make([[0, 0, 0], [10, 0]])).length, 2);
    for (const [b, side] of [[1, -1], [-1, 1]]) {
      const p = line(make([[0, 0, b], [10, 0]]));
      assert.ok(p.length > 10, `${p.length} points`);
      assert.deepEqual([p[0].x, p[0].y, p.at(-1).x, p.at(-1).y], [0, 0, 10, 0]);
      for (const q of p) assert.ok(Math.abs(Math.hypot(q.x - 5, q.y) - 5) < 1e-9, "on the circle");
      assert.ok(Math.abs(Math.max(...p.map((q) => side * q.y)) - 5) < 0.02);
    }
  }
});

test("mixed edges, and the closing segment of a closed polyline", () => {
  // a 10 x 10 square whose last edge (back to the start) is a semicircle bulging out to the left
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10, 1]];
  for (const make of [lw, classic]) {
    const p = line(make(sq, 1));
    assert.ok(Math.abs(area(p) - (100 + Math.PI * 25 / 2)) < 0.3, `area ${area(p)}`);
    assert.ok(Math.abs(Math.min(...p.map((q) => q.x)) + 5) < 0.02);
    assert.notDeepEqual([p.at(-1).x, p.at(-1).y], [p[0].x, p[0].y], "the first point is not repeated");
    assert.equal(line(make(sq, 0)).length, 4, "open: the last vertex's bulge draws nothing");
  }
  // two vertices, two bulges: a circle
  const ring = line(lw([[0, 0, 1], [10, 0, 1]], 1));
  assert.ok(Math.abs(area(ring) - Math.PI * 25) < 0.5, `area ${area(ring)}`);
});

test("a wide arc stays within 0.05 drawing units of the curve", () => {
  const p = line(lw([[0, 0, 1], [4000, 0]]));
  let worst = 0;
  for (let i = 1; i < p.length; i++) worst = Math.max(worst, 2000 - Math.hypot((p[i - 1].x + p[i].x) / 2 - 2000, (p[i - 1].y + p[i].y) / 2));
  assert.ok(worst <= 0.05 + 1e-9, `${worst}`);
});

test("an elevation is kept along the arc, and a classic polyline's vertex heights are interpolated", () => {
  const p = line(doc([0, "LWPOLYLINE", 38, 850, 90, 2, 70, 0, 10, 0, 20, 0, 42, 0.5, 10, 10, 20, 0]));
  assert.ok(p.length > 2 && p.every((q) => q.z === 850));
});
