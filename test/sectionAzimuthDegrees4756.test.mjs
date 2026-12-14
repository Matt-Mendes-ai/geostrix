// TASKS.csv #4756 — a project move rebuilt a section's azimuth (and an inversion line's lineAzimuth) with atan2 on the moved end points in the
// TARGET's units. In a geographic target (EPSG:4326) a degree of longitude is shorter than one of latitude (about 0.56 at 56 N), so a
// north-east section came out near 60 degrees. The bearing is now measured in metres on the ground, as #4690's grid-bearing turn does: the
// expected value is the source azimuth turned with turnGridBearing at the line's middle (its true bearing there).
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { pointTransform, turnGridBearing, bearingTurn } from "../src/lib/reproject.js";
import { emptyFields } from "../src/lib/projectFields.js";

const live = () => {
  const f = emptyFields();
  f.project = { name: "T", epsg: 3156 }; // NAD83(CSRS) / UTM 9N, about 56.4 N
  f.sections = [
    { id: "a", name: "Section 045°", ax: 440000, ay: 6250000, bx: 440707.1, by: 6250707.1, azimuth: 45, contacts: [] },
    { id: "b", name: "NS line", ax: 440000, ay: 6250000, bx: 440000, by: 6251000, azimuth: 0, contacts: [] },
    { id: "c", name: "Section 100°", ax: 440000, ay: 6250000, bx: 440984.8, by: 6249826.4, azimuth: 100, contacts: [] },
  ];
  f.voxelModels = [{ id: "v", name: "inv", cells: [{ x: 440500, y: 6250500, z: 800, dx: 50, dy: 50, dz: 25, value: 1 }],
    params: { lineStart: [440000, 6250000], lineEnd: [440707.1, 6250707.1], lineAzimuth: 45 } }];
  return f;
};
const trueAt = (T, s, a) => turnGridBearing(T, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, a);

for (const to of [4326, 4617]) {
  test(`#4756 sections moved to EPSG:${to} keep their bearing on the ground`, () => {
    const L = live(), T = pointTransform(3156, to), { fields } = reprojectProject(L, 3156, to);
    L.sections.forEach((s, i) => {
      const got = fields.sections[i].azimuth, want = trueAt(T, s, s.azimuth);
      assert.ok(Math.abs(bearingTurn(want, got)) < 0.02, `${s.name}: ${got} vs ${want}`);
    });
    assert.equal(fields.sections[0].name, "Section 044°"); // the auto name follows the true bearing (45 - about 1.6 of convergence, rounded)
    const p = fields.voxelModels[0].params;
    assert.ok(Math.abs(bearingTurn(trueAt(T, { ax: 440000, ay: 6250000, bx: 440707.1, by: 6250707.1 }, 45), p.lineAzimuth)) < 0.02, String(p.lineAzimuth));
  });
}

test("#4756 a projected target is unchanged (atan2 in metres)", () => {
  const { fields } = reprojectProject(live(), 3156, 3157);
  const s = fields.sections[0], az = ((Math.atan2(s.bx - s.ax, s.by - s.ay) * 180) / Math.PI + 360) % 360;
  assert.ok(Math.abs(s.azimuth - Math.round(az * 100) / 100) < 1e-9, `${s.azimuth} vs ${az}`);
});
