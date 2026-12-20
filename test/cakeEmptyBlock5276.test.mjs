// TASKS.csv #5276 (study #5256, seen in #5265 and #5267) — a place in a fault block with no picks at all took the first block's cake. Where a
// tipped fault's plane, extended past its tip, cut a sliver out of a block, the sliver read one throw of another fault off (45-52 m at the
// junction of three faults). It now takes the cake of the block with picks that differs from it at the fewest faults, a tipped fault first
// (past its tip it offsets nothing). Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
const topAt = (r, name, x, y, R) => {
  const s = r.surfaces.find((q) => q.name === name);
  let sum = 0, n = 0;
  for (const [vx, vy, vz] of s.vertices) if (Math.hypot(vx - x, vy - y) < R) { sum += vz; n++; }
  return n ? sum / n : NaN;
};

// fault A: north-striking (dip 85 west) at x = 1000, the east side 60 m down: one top at 300 west, 240 east. Fault C: east-striking at
// y = 1000 (dip 85 north), its evidence and its 30 m (north side down) in the west only, built to end there (a finite extent), so it offsets
// nothing east of A. East of A the holes are north of C's line only: south of it, east of A, is a block of no picks. (A dips west so that
// the first block in key order is a western one.)
function emptyCase() {
  const xA = (z) => 1000 - (400 - z) / Math.tan(85 * D), yC = (z) => 1000 + (400 - z) / Math.tan(85 * D);
  const pts = [];
  for (let x = 100; x < 2000; x += 200) for (let y = 100; y < 2000; y += 200) {
    const east = x > xA(240);
    if (east && y < yC(240)) continue; // no holes there
    if (!east && y > yC(270) && x > 300) continue; // none near C's tip
    const z = east ? 240 : y > yC(270) ? 270 : 300;
    pts.push({ x, y, z, hole_id: `DH-${x}-${y}` });
  }
  const aPts = [200, 800, 1400, 1800].map((y) => ({ x: xA(300), y, z: 300 }));
  const cPts = [0, 100, 200, 300, 400].map((x) => ({ x, y: yC(380), z: 380 }));
  const A = { meshName: "Fault A", points: aPts, orientations: [{ ...aPts[1], dip: 85, azimuth: 270, polarity: 1 }] };
  const C = { meshName: "Fault C", points: cPts, orientations: [{ ...cPts[2], dip: 85, azimuth: 0, polarity: 1 }], extent: { kind: "finite", marginM: 100 } };
  return layerCake([{ meshName: "Top of T", points: pts, orientations: [] }], box, [40, 40, 20], { faults: [A, C] });
}

test("#5276 a block with no picks takes the cake across the tipped fault, not the first block's", () => {
  const r = emptyCase();
  assert.ok(!r.error, r.error);
  let worst = 0, seen = 0;
  for (let x = 1250; x <= 1850; x += 100) for (let y = 150; y <= 750; y += 100) { // the cake's grid nodes there
    const m = topAt(r, "Top of T", x, y, 30);
    if (Number.isFinite(m)) { seen++; worst = Math.max(worst, Math.abs(m - 240)); }
  }
  assert.ok(seen > 30, `${seen} places read`);
  assert.ok(worst < 5, `worst ${worst.toFixed(1)} m south of C's line, east of A (240 there)`);
});
