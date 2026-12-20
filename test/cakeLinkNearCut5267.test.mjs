// TASKS.csv #5267 (study #5265) — a fault cut by another (the #1054 link, #5264) is two planes, each through the cut fault's evidence on
// one side of the fault that cuts it. A point of that evidence lying on the cutting fault itself (a mapped trace drawn up to the other
// fault's trace, or a pick at the junction) was counted on one side, and its half was pulled towards the other half's place. Now evidence
// within a few metres of the cutting fault counts for neither side. Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
const topAt = (r, name, x, y, R = 30) => {
  const s = r.surfaces.find((q) => q.name === name);
  let sum = 0, n = 0;
  for (const [vx, vy, vz] of s.vertices) if (Math.hypot(vx - x, vy - y) < R) { sum += vz; n++; }
  return n ? sum / n : NaN;
};
// fault A: north-striking, dipping 85 east through x = 1000 at z = 400, the east side 60 m down. Fault B: east-striking, dipping 45 north,
// older than A: 45 m down to the north, and moved by A (60 m lower east of A, so its trace is 60 m further north there). One top.
const xA = (z) => 1000 + (400 - z) / Math.tan(85 * D);
const eastOfA = (x, z) => x > xA(z);
const yB = (x, z) => 1000 + (400 - (eastOfA(x, z) ? z + 60 : z)) / Math.tan(45 * D);
const topZ = (x, y) => {
  for (const z of [300, 255, 240, 195]) {
    const e = z === 240 || z === 195, n = z === 255 || z === 195;
    if (eastOfA(x, z) === e && (y > yB(x, z)) === n) return z;
  }
  return NaN;
};
// B's evidence: two points west of A, one east of A, and B's western trace drawn up to A (its end on A, where the western plane meets it)
function nearCase(withJunction) {
  const pts = [];
  for (let x = 100; x < 2000; x += 200) for (let y = 100; y < 2000; y += 150) { const z = topZ(x, y); if (Number.isFinite(z)) pts.push({ x, y, z, hole_id: `DH-${x}-${y}` }); }
  const specs = [{ meshName: "Top of T", points: pts, orientations: [] }];
  const aPts = [200, 800, 1400, 1800].map((y) => ({ x: xA(300), y, z: 300 }));
  const zJ = 400, xJ = xA(zJ) + 0.5, junction = { x: xJ, y: 1000 + (400 - zJ) / Math.tan(45 * D), z: zJ }; // on B's western plane, on A
  const bPts = [[300, 350], [600, 300], [1400, 250]].map(([x, z]) => ({ x, y: yB(x, z), z }));
  const A = { meshName: "Fault A", points: aPts, orientations: [{ ...aPts[1], dip: 85, azimuth: 90, polarity: 1 }], offsets: ["Top of T", "Fault B"] };
  const B = { meshName: "Fault B", points: withJunction ? [...bPts, junction] : bPts, orientations: [{ ...bPts[0], dip: 45, azimuth: 0, polarity: 1 }] };
  return layerCake(specs, box, [40, 40, 20], { faults: [A, B] });
}
// the worst miss of the top east of A, in the strip between B's western plane carried east and B's own place there
const stripWorst = (r) => {
  let worst = 0;
  for (let x = 1200; x <= 1800; x += 100) for (let y = 1050; y <= 1250; y += 25) {
    const z = topZ(x, y), m = topAt(r, "Top of T", x, y);
    if (Number.isFinite(z) && Number.isFinite(m)) worst = Math.max(worst, Math.abs(m - z));
  }
  return worst;
};

test("evidence on the cutting fault counts for neither half of the fault it cuts", () => {
  const base = nearCase(false), r = nearCase(true);
  assert.deepEqual(r.report.faultsSplit, [{ fault: "Fault B", by: "Fault A" }]);
  const wb = stripWorst(base), wr = stripWorst(r);
  assert.ok(wb < 8, `without the junction point: worst ${wb.toFixed(1)} m`);
  assert.ok(wr < 8, `with B's trace end on A: worst ${wr.toFixed(1)} m (it was pulled halfway to the western plane)`);
});

test("a cut fault whose only evidence on one side lies on the cutting fault is one plane, said as a link left out", () => {
  const specs = [{ meshName: "Top of T", points: [{ x: 100, y: 100, z: 300 }, { x: 1900, y: 100, z: 240 }, { x: 100, y: 1900, z: 255 }, { x: 1900, y: 1900, z: 195 }], orientations: [] }];
  const aPts = [200, 800, 1400, 1800].map((y) => ({ x: xA(300), y, z: 300 }));
  const bPts = [[300, 350], [600, 300]].map(([x, z]) => ({ x, y: yB(x, z), z }));
  const junction = { x: xA(400) + 0.5, y: 1000, z: 400 };
  const A = { meshName: "Fault A", points: aPts, orientations: [{ ...aPts[1], dip: 85, azimuth: 90, polarity: 1 }], offsets: ["Top of T", "Fault B"] };
  const B = { meshName: "Fault B", points: [...bPts, junction], orientations: [{ ...bPts[0], dip: 45, azimuth: 0, polarity: 1 }] };
  const r = layerCake(specs, box, [40, 40, 20], { faults: [A, B] });
  assert.equal(r.report.faultsSplit, undefined);
  assert.deepEqual(r.report.faultLinksIgnored, [{ fault: "Fault A", faults: ["Fault B"] }]);
});
