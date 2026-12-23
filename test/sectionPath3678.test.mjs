// A section along a bent line (docs/bent-section.md): the path itself, checked by the note's hand-worked numbers.
// Line A (0, 0), bend V (100, 0), B (186.603, 50): a 30 degree turn to the left. Buffer 25.
import test from "node:test";
import assert from "node:assert/strict";
import { sectionPath, locate, atDistance, splitTrace, addBends, pathProblems, bentSectionFrom } from "../src/lib/sectionPath.js";

const A = { x: 0, y: 0 }, V = { x: 100, y: 0 }, B = { x: 100 + 100 * Math.cos(Math.PI / 6), y: 100 * Math.sin(Math.PI / 6) };
const path = sectionPath([A, V, B]);
const near = (got, want, what, tol = 0.001) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want}`);

test("length, bend distances, azimuths and the turn", () => {
  near(path.length, 200, "length");
  assert.deepEqual(path.bends.map((d) => Math.round(d * 1000) / 1000), [100]);
  near(path.legs[0].azimuth, 90, "leg 1 azimuth");
  near(path.legs[1].azimuth, 60, "leg 2 azimuth");
  near(path.turns[0], 30, "turn, + left");
});

test("a plane sampled along the line: elevations and each leg's apparent dip", () => {
  const z = (d) => 100 - 0.2 * atDistance(path, d).x;
  [[0, 100], [50, 90], [100, 80], [150, 71.34], [200, 62.679]].forEach(([d, want]) => near(z(d), want, `elevation at ${d}`));
  const dip = (d0, d1) => (Math.atan((z(d0) - z(d1)) / (d1 - d0)) * 180) / Math.PI;
  near(dip(0, 100), 11.31, "leg 1", 0.005);
  near(dip(100, 200), 9.83, "leg 2", 0.005);
  assert.equal(atDistance(path, 100).leg, 0, "a point exactly on a bend belongs to the earlier leg");
  assert.equal(atDistance(path, 100.001).leg, 1);
});

// Collar (80, 10, 100), azimuth 090, dip -45: h = depth x 0.707107, x = 80 + h, y = 10, z = 100 - h
const hole = (md) => ({ md, x: 80 + md * Math.SQRT1_2, y: 10, z: 100 - md * Math.SQRT1_2 });
const check = (p, depth, leg, dist, z, offset, what) => {
  near(p.md, depth, `${what} depth`); assert.equal(p.leg, leg, `${what} leg`);
  near(p.dist, dist, `${what} distance`); near(p.z, z, `${what} elevation`); near(p.offset, offset, `${what} offset`);
};

test("the note's hole: broken at the bend, never joined by a false line", () => {
  const runs = splitTrace(path, [0, 28.284271, 56.568542].map(hole));
  assert.deepEqual(runs.map((r) => r.leg), [0, 1]);
  const [one, two] = runs;
  check(one.points[0], 0, 0, 80, 100, 10, "collar");
  check(one.points.at(-1), 24.495, 0, 97.321, 82.679, 10, "break, leg 1 side");
  check(two.points[0], 24.495, 1, 102.679, 82.679, 10, "break, leg 2 side");
  check(two.points[1], 28.284, 1, 105, 80, 8.66, "crosses the plane");
  check(two.points[2], 56.569, 1, 122.321, 60, -1.34, "h = 40");
  near(two.points[0].dist - one.points.at(-1).dist, 5.359, "jump = 2 x 10 x tan 15");
});

test("one long piece over the bend is split the same way; the ends of the line carry on straight", () => {
  const runs = splitTrace(path, [hole(0), hole(56.568542)]);
  assert.deepEqual(runs.map((r) => r.points.length), [2, 2]);
  near(runs[0].points[1].md, 24.495, "break depth");
  near(locate(path, -10, 5).dist, -10, "before A");
  near(locate(path, -10, 5).offset, 5, "before A, left");
  const past = atDistance(path, 220);
  near(locate(path, past.x, past.y).dist, 220, "past B");
});

test("outside the bend the corner's wedge lands on the bend line, with its offset; a tie takes the earlier leg", () => {
  const out = locate(path, 102, -10); // south-east of V: outside a left turn
  near(out.dist, 100, "distance"); assert.equal(out.leg, 0);
  near(out.offset, -Math.hypot(2, 10), "offset, right of the line");
  near(out.from, Math.hypot(2, 10), "distance from the line");
  const tie = locate(path, 100 - 10 * Math.tan(Math.PI / 12), 10);
  assert.equal(tie.leg, 0);
});

test("a drawn segment over a bend gets a marked point at the bend", () => {
  const out = addBends(path, [{ dist: 90, z: 50 }, { dist: 120, z: 80 }]);
  assert.equal(out.length, 3);
  assert.equal(out[1].bend, true);
  near(out[1].dist, 100, "distance"); near(out[1].z, 60, "elevation"); near(out[1].x, 100, "x"); near(out[1].y, 0, "y");
  near(out[2].x, atDistance(path, 120).x, "the other points get their world x too");
  // made again from its own output: the old bend point is remade, not doubled
  assert.equal(addBends(path, out).length, 3);
  // drawn right to left
  assert.deepEqual(addBends(path, [{ dist: 120, z: 80 }, { dist: 90, z: 50 }]).map((p) => Math.round(p.dist)), [120, 100, 90]);
});

test("turns over 90 degrees and legs the bends use up", () => {
  assert.deepEqual(pathProblems(path, 25), { sharp: [], short: [] });
  assert.deepEqual(pathProblems(sectionPath([A, V, { x: 50, y: 20 }]), 25).sharp, [1]);
  // two left turns of 60 degrees around a 20 m leg: 25 x 2 x tan 30 = 28.9 m needed
  const c = Math.cos(Math.PI / 3), s = Math.sin(Math.PI / 3), P = { x: 100 + 20 * c, y: 20 * s };
  const tight = sectionPath([A, V, P, { x: P.x - 100 * c, y: P.y + 100 * s }]);
  assert.deepEqual(pathProblems(tight, 25).short, [1]);
  assert.deepEqual(pathProblems(tight, 10).short, []);
  // the same short leg between a left and a right turn (a curved road) is no fault
  assert.deepEqual(pathProblems(sectionPath([A, V, P, { x: P.x + 100, y: P.y }]), 25).short, []);
});

test("points given twice are dropped; fewer than two distinct points make no path", () => {
  assert.equal(sectionPath([A, A, V, V, B]).legs.length, 2);
  assert.equal(sectionPath([A, A]), null);
});

test("a clicked line becomes a section: numbered, its ends kept; two points or a doubling back do not", () => {
  const r = bentSectionFrom([A, V, B, B], 25, [{ name: "Bent line 1" }], "Bent line");
  assert.equal(r.section.name, "Bent line 2");
  assert.equal(r.section.vertices.length, 3);
  assert.deepEqual([r.section.ax, r.section.by, r.section.corridor], [A.x, B.y, 25]);
  assert.match(r.section.id, /^bent_/);
  assert.equal(bentSectionFrom([A, B], 25, [], "Bent line").error, "points");
  assert.equal(bentSectionFrom([A, V, { x: 50, y: 20 }], 25, [], "Bent line").error, "sharp");
});
