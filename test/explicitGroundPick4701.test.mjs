// TASKS.csv #4701 — 'Follow the terrain': a pick at ground level is a contact like any other (it was left out of the depth range, so
// the surface sat at the deepest pick there). A pick clearly above the ground still does not set the range, and is named. Made-up flat
// and sloping ground; every pick is compared with the mesh.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fitExplicitSurface } from "../src/lib/explicitSurface.js";

const flat = () => 100;
const corners = [[0, 0], [100, 0], [0, 100], [100, 100]];
const picks = (first, rest = 90) => corners.map(([x, y], i) => ({ x, y, z: i ? rest : first, src: "pick" }));
const fit = (pts, groundAt = flat) => fitExplicitSurface(pts, { follow: true, groundAt, margin: 0, resolution: 20 });
const zAt = (res, x, y) => { const P = res.positions; let best = Infinity, z = NaN; for (let k = 0; k < P.length; k += 3) { const d = Math.hypot(P[k] - x, P[k + 1] - y); if (d < best) { best = d; z = P[k + 2]; } } assert.ok(best < 0.5, `a vertex at ${x}, ${y}`); return z; };

test("a pick at the ground, just under and just over it: the mesh passes through every pick", () => {
  for (const [first, want] of [[100, 100], [99.99, 99.99], [100.01, 100], [99, 99]]) {
    const res = fit(picks(first));
    assert.ok(Math.abs(zAt(res, 0, 0) - want) < 0.02, `first pick ${first}: ${zAt(res, 0, 0)}`);
    for (const [x, y] of corners.slice(1)) assert.ok(Math.abs(zAt(res, x, y) - 90) < 0.02, `${x}, ${y}: ${zAt(res, x, y)}`);
    assert.equal(res.above.length, 0, `${first} is at the ground`);
  }
});

test("the same on a slope", () => {
  const g = (x, y) => 100 + 0.2 * x + 0.1 * y;
  const pts = corners.map(([x, y], i) => ({ x, y, z: g(x, y) - (i ? 10 : 0), src: "pick" }));
  const res = fit(pts, g);
  for (const p of pts) assert.ok(Math.abs(zAt(res, p.x, p.y) - p.z) < 0.02, `${p.x}, ${p.y}: ${zAt(res, p.x, p.y)} vs ${p.z}`);
});

test("a pick well above the ground is named, and does not set the range", () => {
  const pts = picks(103); pts[0] = { ...pts[0], hole: "DH-1", md: 2, src: "hole" };
  const res = fit(pts);
  assert.equal(res.follow.lo, 10);
  assert.deepEqual(res.above.map((p) => [p.hole, p.md]), [["DH-1", 2]]);
});

test("the short status carries the note, and a surface that follows the ground is drawn ahead of it", () => {
  const p = fs.readFileSync(new URL("../src/components/ExplicitSurfacePanel.jsx", import.meta.url), "utf8");
  assert.match(p, /tr\("Above ground, left out: \{list\}\.", \{ list: inputList\(res\.above\) \}\)/);
  assert.match(p, /short: aboveNote \? `\$\{aboveNote\} \$\{short\}` : short,/);
  assert.match(p, /polygonOffset = !!res\.follow/);
  const v = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /polygonOffset: !!s\.params\?\.frame\?\.startsWith\("depth below the terrain"\)/);
});
