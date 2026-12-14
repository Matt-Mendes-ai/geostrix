// TASKS.csv #4688 (Codex audit 09, GS-61) — changing the project CRS left design lines and design strings at their old coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectXY, pointTransform, turnGridBearing } from "../src/lib/reproject.js";
import { computeLine } from "../src/lib/designLines.js";
import { emptyFields } from "../src/lib/projectFields.js";

const T = pointTransform(32610, 32611);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const at = (p, x, y, tol, what) => { const [X, Y] = T(x, y); near(p[0], X, tol, `${what} x`); near(p[1], Y, tol, `${what} y`); };

function project() {
  const live = emptyFields();
  live.project = { name: "T", epsg: 32610 };
  live.collars = [{ hole_id: "H1", x: 500000, y: 6100000, z: 320, azimuth: 90, dip: -60 }];
  live.designLines = [{ id: "l", name: "Decline", color: "#fff", visible: true, profile: { width: 5, height: 5 }, start: { x: 500000, y: 6100000, z: 320 }, azimuth: 90,
    segments: [{ type: "straight", length: 100, azimuth: null, grade: -15 }, { type: "curve", radius: 25, turn: "right", angle: 90, grade: -15 }, { type: "straight", length: 50, azimuth: 200, grade: 0 }] },
  { id: "e", name: "Not started", start: { x: null, y: null, z: 320 }, azimuth: null, segments: [] }];
  live.designStrings = [{ id: "s", name: "Drift", closed: false, vertices: [[500000, 6100000, 320], [500100, 6100050, 310]] }];
  return live;
}

test("#4688 strings: every vertex moves as the collar does, heights kept", () => {
  const { fields: f, report } = reprojectProject(project(), 32610, 32611);
  const [s] = f.designStrings;
  at(s.vertices[0], 500000, 6100000, 1e-6, "vertex 1"); at(s.vertices[1], 500100, 6100050, 1e-6, "vertex 2");
  assert.deepEqual(s.vertices.map((v) => v[2]), [320, 310]);
  assert.equal(f.designStrings.length, 1);
  assert.equal(report.counts["design strings"], 1);
});

test("#4688 lines: the start moves, grid headings turn where they apply, the design is kept and the route lands on the moved ground", () => {
  const live = project();
  const { fields: f, report } = reprojectProject(live, 32610, 32611);
  const [l, unstarted] = f.designLines, [old] = live.designLines;
  const c = reprojectXY(500000, 6100000, 32610, 32611);
  near(l.start.x, c.x, 1e-6, "start x"); near(l.start.y, c.y, 1e-6, "start y"); near(l.start.x, f.collars[0].x, 1e-6, "with the collar");
  assert.equal(l.start.z, 320);
  near(l.azimuth, turnGridBearing(T, 500000, 6100000, 90), 1e-6, "start heading");
  assert.ok(Math.abs(l.azimuth - 90) > 3, "UTM 10 to 11 turns grid north by several degrees");
  assert.equal(l.segments[0].azimuth, null);
  const before = computeLine(old), after = computeLine(l);
  near(l.segments[2].azimuth, turnGridBearing(T, before.segments[2].start[0], before.segments[2].start[1], 200), 1e-6, "segment heading");
  const design = (x) => x.segments.map(({ type, length, radius, angle, turn, grade }) => ({ type, length, radius, angle, turn, grade }));
  assert.deepEqual(design(l), design(old));
  assert.equal(after.vertices.length, before.vertices.length);
  after.vertices.forEach((v, i) => { at(v, before.vertices[i][0], before.vertices[i][1], 0.4, `vertex ${i}`); near(v[2], before.vertices[i][2], 1e-9, `height ${i}`); });
  assert.deepEqual(unstarted, live.designLines[1]);
  assert.equal(report.counts["design lines"], 2);
  assert.doesNotMatch(report.notes.join(" "), /Design line/);
});

test("#4688 a first curve with no heading keeps its direction on the ground; headings turn with 'keep azimuth numbers' too", () => {
  const live = project();
  live.designLines = [{ id: "c", name: "C", start: { x: 500000, y: 6100000, z: 0 }, azimuth: null, segments: [{ type: "curve", radius: 40, turn: "left", angle: 90, grade: 0 }] }];
  for (const rotateAzimuths of [true, false]) {
    const l = reprojectProject(live, 32610, 32611, { rotateAzimuths }).fields.designLines[0];
    computeLine(l).vertices.forEach((v, i) => { const o = computeLine(live.designLines[0]).vertices[i]; at(v, o[0], o[1], 0.2, `vertex ${i}`); });
  }
});

test("#4688 a long line that ends off the moved ground says by how much", () => {
  const live = project();
  live.designLines = [{ id: "l", name: "Long drive", start: { x: 500000, y: 6100000, z: 0 }, azimuth: 90, segments: [{ type: "straight", length: 3000, azimuth: null, grade: 0 }] }];
  const { report } = reprojectProject(live, 32610, 32611);
  const note = report.notes.find((n) => /Long drive/.test(n));
  assert.ok(note, report.notes.join(" | "));
  const m = Number(/(\d+(\.\d+)?) m\b/.exec(note)[1]);
  assert.ok(m > 1 && m < 10, note);
});

test("#4688 there and back restores the designs", () => {
  const live = project();
  const there = { ...live, ...reprojectProject(live, 32610, 32611).fields };
  const back = { ...there, ...reprojectProject(there, 32611, 32610).fields };
  near(back.designStrings[0].vertices[1][0], 500100, 0.01, "string x"); near(back.designLines[0].start.y, 6100000, 0.01, "start y");
  near(back.designLines[0].azimuth, 90, 0.01, "heading"); near(back.designLines[0].segments[2].azimuth, 200, 0.01, "segment heading");
});
