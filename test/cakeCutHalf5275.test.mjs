// TASKS.csv #5275 (study #5256, found in #5267) — a fault cut by another (#5264) is two planes, each through its own evidence on one side of
// the fault that cuts it; with no evidence on one side the link was dropped, and the one plane ran on across the cutting fault at its old
// place (a strip of wrong tops there). That side's plane is now the other side's moved by the cutting fault's step, measured from the tops on
// both sides of it; the sign from its down side. Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { layerCake } from "../src/lib/layerCake.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
const topAt = (r, name, x, y, R = 30) => {
  const s = r.surfaces.find((q) => q.name === name);
  let sum = 0, n = 0;
  for (const [vx, vy, vz] of s.vertices) if (Math.hypot(vx - x, vy - y) < R) { sum += vz; n++; }
  return n ? sum / n : NaN;
};

// fault A: north-striking (dip 85 east) at x = 1000; the east side `throwA` down. Fault B: east-striking, dipping 45 north, 45 m down to the
// north, older than A and moved by it (its plane `throwA` lower east of A). One top, 300 m in the south-west block. B's evidence on one
// side of A only (`bSide`: "west" or "east").
function cutCase({ throwA = 60, bSide = "west", tops = true } = {}) {
  const xA = (z) => 1000 + (400 - z) / Math.tan(85 * D), eastOfA = (x, z) => x > xA(z);
  const yB = (x, z) => 1000 + (400 - (eastOfA(x, z) ? z + throwA : z)) / Math.tan(45 * D);
  const topZ = (x, y) => {
    for (const [z, e, n] of [[300, 0, 0], [255, 0, 1], [300 - throwA, 1, 0], [255 - throwA, 1, 1]]) if (eastOfA(x, z) === !!e && (y > yB(x, z)) === !!n) return z;
    return NaN;
  };
  const pts = [];
  for (let x = 100; x < 2000; x += 200) for (let y = 100; y < 2000; y += 150) {
    const z = topZ(x, y);
    if (Number.isFinite(z) && (tops || x < 1000)) pts.push({ x, y, z, hole_id: `DH-${x}-${y}` });
  }
  const aPts = [200, 800, 1400, 1800].map((y) => ({ x: xA(300), y, z: 300 }));
  const bAt = bSide === "west" ? [[300, 350], [600, 300], [800, 250]] : [[1300, 300], [1600, 250], [1800, 300]];
  const bPts = bAt.map(([x, z]) => ({ x, y: yB(x, z), z }));
  const A = { meshName: "Fault A", points: aPts, orientations: [{ ...aPts[1], dip: 85, azimuth: 90, polarity: 1 }], offsets: ["Top of T", "Fault B"] };
  const B = { meshName: "Fault B", points: bPts, orientations: [{ ...bPts[0], dip: 45, azimuth: 0, polarity: 1 }, { ...bPts[2], dip: 45, azimuth: 0, polarity: 1 }] };
  const r = layerCake([{ meshName: "Top of T", points: pts, orientations: [] }], box, [40, 40, 20], { faults: [A, B] });
  // the worst miss of the top on the side with no evidence of B, across B's place there and its old place
  const xs = bSide === "west" ? [1200, 1800] : [200, 800];
  let worst = 0;
  for (let x = xs[0]; x <= xs[1]; x += 100) for (let y = 1000; y <= 1300; y += 25) {
    const z = topZ(x, y), m = topAt(r, "Top of T", x, y);
    if (Number.isFinite(z) && Number.isFinite(m)) worst = Math.max(worst, Math.abs(m - z));
  }
  return { r, worst };
}

test("#5275 no evidence of the cut fault east of the cutting fault (its down side): its plane there is the west one moved down by the step", () => {
  const { r, worst } = cutCase();
  assert.ok(!r.error, r.error);
  assert.equal(r.report.faultLinksIgnored, undefined);
  const s = r.report.faultsSplit?.[0];
  assert.equal(s?.fault, "Fault B");
  assert.ok(Math.abs(s.movedM + 60) < 6, `moved ${s.movedM} m (60 m down)`);
  assert.ok(worst < 8, `worst ${worst.toFixed(1)} m east of A by B`);
});

test("#5275 no evidence west of it (its up side): moved up by the step", () => {
  const { r, worst } = cutCase({ bSide: "east", throwA: 40 });
  const s = r.report.faultsSplit?.[0];
  assert.ok(s && Math.abs(s.movedM - 40) < 6, `moved ${s?.movedM} m (40 m up)`);
  assert.ok(worst < 8, `worst ${worst.toFixed(1)} m west of A by B`);
});

test("#5275 no tops on one side of the cutting fault, so no step: the link is dropped and said, as before", () => {
  const { r } = cutCase({ tops: false });
  assert.deepEqual(r.report.faultLinksIgnored, [{ fault: "Fault A", faults: ["Fault B"] }]);
  assert.equal(r.report.faultsSplit, undefined);
});

test("#5275 the run's notice names the moved fault and the step", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /rp\.faultsSplit\?\.some\(\(s\) => s\.movedM != null\)/);
});
