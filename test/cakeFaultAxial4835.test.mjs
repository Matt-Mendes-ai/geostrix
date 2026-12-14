// TASKS.csv #4835 — the layer-cake's faultPlane summed the orientations' poles, so two readings of the same steep fault written with opposite
// dip directions (89° toward 90 and toward 270: 2° apart as planes) cancelled to a vertical pole, a horizontal fault; at exactly 90° the
// trace gave no plane. The normal is now the principal axis of the poles' orientation tensor (a pole and its opposite are the same), and
// readings that disagree (no clear axis) are not used: the plane comes from the points if they span one, and the fault is named as
// conflicting.
import { test } from "node:test";
import assert from "node:assert/strict";
import { faultPlane, layerCake } from "../src/lib/layerCake.js";

const trace = [{ x: 50, y: 0, z: 50 }, { x: 50, y: 50, z: 50 }, { x: 50, y: 100, z: 50 }]; // north-south, in a line
const steep = (n) => Math.abs(n[2]) < 0.05 && Math.abs(Math.abs(n[0]) - 1) < 0.05; // a near-vertical north-south plane: normal along x
const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));

test("opposite readings of a steep fault give a steep plane, in either order", () => {
  for (const dip of [85, 89, 90]) for (const o of perms([{ dip, azimuth: 90 }, { dip, azimuth: 270 }])) {
    const p = faultPlane({ points: trace, orientations: o });
    assert.ok(p && steep(p.n), `${dip}: ${JSON.stringify(p?.n)}`);
  }
  for (const o of perms([{ dip: 89, azimuth: 90 }, { dip: 88, azimuth: 270 }, { dip: 90, azimuth: 92 }])) {
    const a = faultPlane({ points: trace, orientations: o }).n, b = faultPlane({ points: trace, orientations: perms(o)[3] }).n;
    assert.ok(Math.abs(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) - 1) < 1e-9);
  }
});

test("a single reading and agreeing readings still give their plane", () => {
  const p = faultPlane({ points: trace, orientations: [{ dip: 60, azimuth: 90 }] });
  assert.ok(Math.abs(p.n[2] - 0.5) < 1e-9 && Math.abs(Math.abs(p.n[0]) - Math.sin(Math.PI / 3)) < 1e-9);
  assert.equal(p.conflicting, undefined);
});

test("readings that disagree are not used: the points' plane if they span one, else none; the run names the fault", () => {
  const conflict = [{ dip: 60, azimuth: 0 }, { dip: 60, azimuth: 90 }, { dip: 60, azimuth: 180 }, { dip: 60, azimuth: 270 }];
  assert.equal(faultPlane({ points: trace, orientations: conflict }), null);
  const spread = [{ x: 50, y: 0, z: 90 }, { x: 50, y: 100, z: 90 }, { x: 50, y: 50, z: 10 }]; // a vertical plane at x = 50
  const p = faultPlane({ points: spread, orientations: conflict });
  assert.ok(p && p.conflicting === true && Math.abs(Math.abs(p.n[0]) - 1) < 1e-6, JSON.stringify(p));
  const unit = (z) => ({ meshName: "Top", points: [[10, 10], [90, 10], [10, 90], [90, 90]].map(([x, y], i) => ({ x, y, z, hole_id: `DH-23-00${i}` })) });
  const r = layerCake([unit(60)], [0, 100, 0, 100, 0, 100], [4, 4, 4], { maxNodes: 8, faults: [{ meshName: "F1", points: trace, orientations: conflict }] });
  assert.deepEqual(r.report.faultsConflicting, ["F1"]);
  assert.deepEqual(r.report.faultsLeftOut, ["F1"]);
});
