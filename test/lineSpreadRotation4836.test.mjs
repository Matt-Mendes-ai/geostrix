// TASKS.csv #4836 (Codex audit 22, GS-194) — the input check's "points on one line" test found the main axis by power iteration from (1, 1, 1),
// which stalls when the line is at right angles to that start: three points along (1, -1, 0) read 81.65 m of spread and passed as a plane.
// The spread off the main axis now comes from the covariance's eigenvalues, the same in every direction. Made-up points.
import test from "node:test";
import assert from "node:assert/strict";
import { lineSpread, checkStackInputs } from "../src/lib/gempyInputCheck.js";

const rot = (p, az, pl) => { // turn about z by az, then tilt about x by pl (degrees)
  const a = (az * Math.PI) / 180, b = (pl * Math.PI) / 180;
  const x = p.x * Math.cos(a) - p.y * Math.sin(a), y = p.x * Math.sin(a) + p.y * Math.cos(a);
  return { x: 1000 + x, y: 2000 + y * Math.cos(b) - p.z * Math.sin(b), z: 300 + y * Math.sin(b) + p.z * Math.cos(b) };
};
const line = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }];
const nearLine = [...line, { x: 150, y: 0.2, z: 0 }];
const plane = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }, { x: 100, y: 100, z: 0 }];
const turns = [[0, 0], [45, 0], [90, 0], [135, 0], [-45, 0], [30, 60], [200, 35], [315, 80]];

test("collinear points read no spread in any direction, including the one the old start missed", () => {
  const diag = [0, 1, 2].map((k) => ({ x: (k * 100) / Math.SQRT2, y: (-k * 100) / Math.SQRT2, z: 0 }));
  assert.ok(lineSpread(diag) < 1e-6, `along (1, -1, 0): ${lineSpread(diag)}`);
  for (const [az, pl] of turns) assert.ok(lineSpread(line.map((p) => rot(p, az, pl))) < 1e-6, `${az} / ${pl}`);
});

test("near-collinear and planar points read the same spread whatever the direction", () => {
  const n0 = lineSpread(nearLine), p0 = lineSpread(plane);
  assert.ok(n0 > 0 && n0 < 0.2, `near line: ${n0}`);
  assert.ok(p0 > 40, `plane: ${p0}`);
  for (const [az, pl] of turns) {
    assert.ok(Math.abs(lineSpread(nearLine.map((p) => rot(p, az, pl))) - n0) < 1e-6, `near line ${az} / ${pl}`);
    assert.ok(Math.abs(lineSpread(plane.map((p) => rot(p, az, pl))) - p0) < 1e-6, `plane ${az} / ${pl}`);
  }
});

test("the check names a surface on a line in every direction, and never a plane", () => {
  for (const [az, pl] of turns) {
    const onLine = checkStackInputs([{ label: "Unit A", points: line.map((p) => rot(p, az, pl)), orientations: [{ x: 1000, y: 2000, z: 300, dip: 20, azimuth: 90 }] }]);
    assert.deepEqual(onLine.risks.map((r) => r.kind), ["onALine"], `${az} / ${pl}`);
    const flat = checkStackInputs([{ label: "Unit A", points: plane.map((p) => rot(p, az, pl)), orientations: [{ x: 1000, y: 2000, z: 300, dip: 20, azimuth: 90 }] }]);
    assert.deepEqual(flat.risks, [], `${az} / ${pl}`);
  }
});
