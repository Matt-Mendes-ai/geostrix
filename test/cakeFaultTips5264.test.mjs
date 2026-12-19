// TASKS.csv #5264 (study #5256) — the layer-cake's faults were planes through the whole box: a fault that dies out (a tip) stepped the tops
// past its end, and a fault cut by another ("A also offsets B", #1054) was one plane, its link dropped. Now a fault built with a finite
// extent tapers its throw to 0 at its tip line and the blocks merge past it; a linked fault is two planes, one each side of the fault
// that cuts it. Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
const topAt = (r, name, x, y, R = 75) => { // the modelled top about (x, y): the mean of its mesh's vertices within R
  const s = r.surfaces.find((q) => q.name === name);
  let sum = 0, n = 0;
  for (const [vx, vy, vz] of s.vertices) if (Math.hypot(vx - x, vy - y) < R) { sum += vz; n++; }
  return n ? sum / n : NaN;
};

// a normal fault striking north (x = 1000 at z = 400, dipping 60 east), its evidence from y = -1000 (south of the box) to 900, built with a
// 100 m margin: its ellipse's centre at y = -50 and its tip at y = 1000. Its throw (down to the east) falls linearly from 45 m at the centre
// to 0 at the tip (38.6 m at y = 100); two flat tops (300 and 250 west of it). Holes every 200 m on the west side, one row (y = 100) on the
// east: nothing on the east says where the fault ends.
const throwAt = (y) => 45 * Math.min(1, Math.max(0, 1 - Math.abs(y + 50) / 1050));
const fx = (z) => 1000 + (400 - z) / Math.tan(60 * D);
function tipCase(extent) {
  const pts = [[], []];
  for (let x = 100; x < 2000; x += 200) for (let y = 100; y < 2000; y += 200) {
    [300, 250].forEach((z0, k) => { // each pick on its own side of the plane at its own depth
      const zE = z0 - throwAt(y), east = x > fx(zE);
      if ((east && y > 100) || (!east && x > fx(z0))) return;
      pts[k].push({ x, y, z: east ? zE : z0, hole_id: `DH-${x}-${y}` });
    });
  }
  const specs = [{ meshName: "Top of B", points: pts[0], orientations: [] }, { meshName: "Top of C", points: pts[1], orientations: [] }];
  const ev = Array.from({ length: 20 }, (_, i) => -1000 + i * 100).map((y) => ({ x: fx(380), y, z: 380 }));
  const fault = { meshName: "Fault A", points: ev, orientations: [{ ...ev[12], dip: 60, azimuth: 90, polarity: 1 }], ...(extent ? { extent } : {}) };
  return layerCake(specs, box, [40, 40, 20], { faults: [fault] });
}

test("a fault with a tip: no step past it, the full throw well inside it", () => {
  const r = tipCase({ kind: "finite", marginM: 100 });
  assert.ok(!r.error, r.error);
  // past the tip (y = 1500) the east side has no picks: its top is the west's, not the south's 40 m drop carried north
  for (const name of ["Top of B", "Top of C"]) {
    const w = topAt(r, name, 700, 1500), e = topAt(r, name, 1400, 1500);
    assert.ok(Math.abs(e - w) < 4, `${name}: past the tip ${w.toFixed(1)} west, ${e.toFixed(1)} east`);
  }
  // well inside it the step stays (38.6 m at y = 100)
  const w = topAt(r, "Top of B", 700, 100), e = topAt(r, "Top of B", 1400, 100);
  assert.ok(Math.abs(w - e - 38.6) < 3, `inside: ${w.toFixed(1)} west, ${e.toFixed(1)} east`);
  assert.deepEqual(r.report.faultTips, ["Fault A"]);
  const th = r.report.faultThrows;
  assert.ok(th.length === 1 && th[0].throwM.every((t) => Math.abs(t + 45) < 2), `the hanging wall 45 m down at the centre: ${JSON.stringify(th)}`);
  // the fault's own mesh ends near its tip line (100 m past its last evidence along strike)
  const fm = r.surfaces.find((s) => s.name === "Fault A");
  const ymax = Math.max(...fm.vertices.map((v) => v[1]));
  assert.ok(ymax < 1150 && ymax > 850, `fault mesh to y ${ymax}`);
});

test("through the box (no extent): today's blocks, the step carried on past the evidence", () => {
  const r = tipCase(null);
  const w = topAt(r, "Top of B", 700, 1500), e = topAt(r, "Top of B", 1400, 1500);
  assert.ok(w - e > 20, `${w} ${e}`);
  assert.equal(r.report.faultTips, undefined);
});

// fault A: north-striking, vertical-ish (dip 85 east) at x = 1000, the east side 60 m down. Fault B: east-striking, dipping 45 north, older
// than A: 45 m down to the north, and moved by A (60 m lower east of A, so its trace is 60 m further north there). One top, 300 m in the
// south-west block.
const xA = (z) => 1000 + (400 - z) / Math.tan(85 * D);
const eastOfA = (x, z) => x > xA(z);
const yB = (x, z) => 1000 + (400 - (eastOfA(x, z) ? z + 60 : z)) / Math.tan(45 * D); // B's present place
const topZ = (x, y) => { // the top's elevation: 300, minus 60 east of A, minus 45 north of B (checked at the top itself)
  for (const z of [300, 255, 240, 195]) {
    const e = z === 240 || z === 195, n = z === 255 || z === 195;
    if (eastOfA(x, z) === e && (y > yB(x, z)) === n) return z;
  }
  return NaN;
};
function linkCase(link) {
  const pts = [];
  for (let x = 100; x < 2000; x += 200) for (let y = 100; y < 2000; y += 150) { const z = topZ(x, y); if (Number.isFinite(z)) pts.push({ x, y, z, hole_id: `DH-${x}-${y}` }); }
  const specs = [{ meshName: "Top of T", points: pts, orientations: [] }];
  const aPts = [200, 800, 1400, 1800].map((y) => ({ x: xA(300), y, z: 300 }));
  const bPts = [[300, 350], [600, 300], [1400, 250], [1700, 300]].map(([x, z]) => ({ x, y: yB(x, z), z }));
  const A = { meshName: "Fault A", points: aPts, orientations: [{ ...aPts[1], dip: 85, azimuth: 90, polarity: 1 }], ...(link ? { offsets: ["Top of T", "Fault B"] } : {}) };
  const B = { meshName: "Fault B", points: bPts, orientations: [{ ...bPts[0], dip: 45, azimuth: 0, polarity: 1 }, { ...bPts[2], dip: 45, azimuth: 0, polarity: 1 }] };
  return layerCake(specs, box, [40, 40, 20], { faults: [A, B] });
}

test("a fault cut by another (the #1054 link) is two planes, one each side of the fault that cuts it", () => {
  const r = linkCase(true);
  assert.ok(!r.error, r.error);
  assert.equal(r.report.faultLinksIgnored, undefined);
  assert.deepEqual(r.report.faultsSplit, [{ fault: "Fault B", by: "Fault A" }]);
  // the strip east of A between B's western plane carried east and B's own place there: the top's own (unfaulted by B) level
  let worst = 0;
  for (let x = 1200; x <= 1800; x += 100) for (let y = 1050; y <= 1250; y += 25) {
    const z = topZ(x, y), m = topAt(r, "Top of T", x, y, 30);
    if (Number.isFinite(z) && Number.isFinite(m)) worst = Math.max(worst, Math.abs(m - z));
  }
  assert.ok(worst < 8, `worst ${worst.toFixed(1)} m east of A by B`);
  // B is drawn as two pieces, each on its own side of A
  assert.ok(r.surfaces.some((s) => s.name === "Fault B"), "B drawn");
});

test("without the link the fault is one plane, as before", () => {
  const r = linkCase(false);
  assert.equal(r.report.faultsSplit, undefined);
});
