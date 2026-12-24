// TASKS.csv #5585 (Fable results review 2) — a vein solid's volume in two parts, between the holes and past them, and the holes that go through it without
// logging a vein. Hand-worked veins, made-up holes: a 2 m vein drilled on a square grid, so the part between the holes is (area of the grid) x 2 m.
import test from "node:test";
import assert from "node:assert/strict";
import { buildVeinModel } from "../src/lib/vein.js";
import { veinVolumeParts, betweenTriangles, barrenHoles, crossingsOf, holeGroups } from "../src/lib/veinExtent.js";

const near = (a, b, tol, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} against ${b}`);
const T = 2, TOP = 100;
// vertical holes at (x, y) cut a plane that dips `dip` degrees east through (0, 0, 0); the vein is 2 m thick, square to the plane
const zAt = (x, dip) => -x * Math.tan((dip * Math.PI) / 180), half = (dip) => T / 2 / Math.cos((dip * Math.PI) / 180);
const cut = (id, x, y, dip = 0) => { const z = zAt(x, dip), h = half(dip); return { holeId: id, from: TOP - z - h, to: TOP - z + h, hw: { x, y, z: z + h }, fw: { x, y, z: z - h } }; };
const hole = (id, x, y, depth = 400) => ({ hole_id: id, pts: [{ md: 0, x, y, z: TOP }, { md: depth, x, y, z: TOP - depth }] });
const grid = (n, d, dip, skip = () => false) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!skip(i, j)) out.push(cut(`DH-${i}${j}`, i * d, j * d, dip)); return out; };
const build = (list, o = {}) => buildVeinModel(list, { planar: true, ...(list.length < 3 ? { dip: 0, dipDir: 90 } : {}), ...o });
const meshVolume = (m) => { const P = m.solid.positions; let v = 0; for (const [a, b, c] of m.solid.faces) { const p = P[a], q = P[b], r = P[c]; v += p.x * (q.y * r.z - q.z * r.y) - p.y * (q.x * r.z - q.z * r.x) + p.z * (q.x * r.y - q.y * r.x); } return v / 6; };

test("a flat vein: the part between the holes is the drilled square times 2 m, and the two parts are the solid", () => {
  for (const [n, d, ratio] of [[5, 50, 2.76], [3, 40, 5.28]]) { // the ratios Main measured
    const m = build(grid(n, d, 0)), p = veinVolumeParts(m), square = ((n - 1) * d) ** 2 * T;
    near(p.between, square, 1e-6 * square, `${n} x ${n}`);
    near(p.total, meshVolume(m), 1e-6 * p.total, "the solid's own volume");
    near(p.between + p.past, p.total, 1e-9 * p.total);
    near(p.total / square, ratio, 0.03, "solid / drilled");
  }
});

test("a dipping vein: the same, on the plane's own area", () => {
  const dip = 60, m = build(grid(5, 50, dip)), p = veinVolumeParts(m), want = 200 * (200 / Math.cos((dip * Math.PI) / 180)) * T;
  near(m.plane.dip, dip, 1e-6); near(p.between, want, 1e-6 * want);
  near(p.total, meshVolume(m), 1e-6 * p.total);
});

test("a vein that thins: between is worked on the thickness, not the area", () => {
  const list = grid(4, 50, 0).map((c, k) => { const h = 0.5 + (k % 4) * 0.5; return { ...c, hw: { ...c.hw, z: h }, fw: { ...c.fw, z: -h } }; });
  const m = build(list), p = veinVolumeParts(m);
  near(p.total, meshVolume(m), 1e-6 * p.total); assert.ok(p.between > 150 * 150 * 1 && p.between < 150 * 150 * 4);
});

test("few intercepts, or one line of holes: nothing lies between them", () => {
  for (const list of [[cut("A", 0, 0)], [cut("A", 0, 0), cut("B", 50, 0)], [0, 1, 2, 3].map((k) => cut(`L${k}`, k * 50, 0))]) {
    const p = veinVolumeParts(build(list, { dip: 0, dipDir: 90, searchRadius: 60 }));
    assert.equal(p.between, 0); assert.ok(p.past > 0 && p.past === p.total);
  }
});

const area = (tris) => tris.reduce((s, [a, b, c]) => s + ((b.u - a.u) * (c.v - a.v) - (c.u - a.u) * (b.v - a.v)) / 2, 0);
const uv = (list) => list.map(([u, v]) => ({ u, v }));
test("a hollow outline: the notch of an L of holes is not between them; a missing hole inside is", () => {
  const L = []; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) if (i <= 1 || j <= 1) L.push([i * 50, j * 50]);
  const got = area(betweenTriangles(uv(L), 75)), arms = 2 * 300 * 50 - 50 * 50, hull = 300 * 300 - (250 * 250) / 2;
  assert.ok(got >= arms - 1e-6 && got <= arms + 5000, `${got}: the arms ${arms}, their hull ${hull}`);
  const G = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!(i === 2 && j === 2)) G.push([i * 50, j * 50]);
  near(area(betweenTriangles(uv(G), 75)), 200 * 200, 1e-6);
});

test("drilling on lines 100 m apart with holes 40 m apart is one group when the search joins them, else each line alone", () => {
  const S = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) S.push([i * 100, j * 40]);
  near(area(betweenTriangles(uv(S), 60)), 300 * 160, 1e-6);
  assert.equal(area(betweenTriangles(uv(S), 45)), 0); // 2 x 45 m does not reach the next line: the solid is separate strips
  const two = [[0, 0], [50, 0], [0, 50], [50, 50], [3000, 0], [3050, 0], [3000, 50], [3050, 50]];
  near(area(betweenTriangles(uv(two), 75)), 2 * 2500, 1e-6);
});

// the barren holes: one inside the drilling, one just past it, one out of reach
const model = build(grid(5, 50, 0, (i, j) => i === 2 && j === 2));
const built = new Set(model.intercepts.map((i) => i.holeId)), log = (id, value = "AND", from = 0, to = 400) => ({ hole_id: id, from, to, value });
const ask = (traces, loggedRows, veinRows = [], m = model) => barrenHoles(m, traces, { veinRows, loggedRows, used: built });
test("a barren hole inside the drilling and one just past it are counted; one out of reach is not", () => {
  const holes = [hole("IN", 100, 100), hole("OUT", 240, 100), hole("FAR", 400, 100)];
  assert.deepEqual(ask(holes, holes.map((h) => log(h.hole_id))), { barren: ["IN", "OUT"], unlogged: [] });
  const [c] = crossingsOf(model, holes[0].pts); near(c.from, 99, 1e-6); near(c.to, 101, 1e-6);
});

test("a hole with no log there is not a barren hole; nor is one that logged the vein, or stops above it", () => {
  assert.deepEqual(ask([hole("IN", 100, 100)], []), { barren: [], unlogged: ["IN"] });
  assert.deepEqual(ask([hole("IN", 100, 100)], [log("IN", "AND", 0, 80), log("IN", "AND", 120, 400)]), { barren: [], unlogged: ["IN"] }); // a gap in the log over the vein
  assert.deepEqual(ask([hole("IN", 100, 100)], [log("IN")], [log("IN", "QV", 100, 100.5)]), { barren: [], unlogged: [] }); // logged, but left out of the run
  assert.deepEqual(ask([hole("IN", 100, 100)], [log("IN")], [log("IN", "QV", 300, 302)]).barren, ["IN"]); // the code is logged 200 m deeper, not here
  assert.deepEqual(ask([hole("IN", 100, 100, 60)], [log("IN")]), { barren: [], unlogged: [] });
  assert.deepEqual(ask([hole("DH-00", 0, 0)], [log("DH-00")]), { barren: [], unlogged: [] }); // built the model
});

test("an inclined hole through a dipping vein 0.2 m thick is found, with its length in the vein", () => {
  const thin = grid(5, 50, 60).map((c) => { const m = (c.hw.z + c.fw.z) / 2; return { ...c, hw: { ...c.hw, z: m + 0.2 }, fw: { ...c.fw, z: m - 0.2 } }; }), m = build(thin);
  const s = Math.SQRT1_2, start = { y: 110, z: 0 }, L = 300, pts = [0, 40, 95, L].map((md) => ({ md, x: 200 - s * md, y: start.y, z: start.z - s * md }));
  const c = crossingsOf(m, pts), t = 0.4 * Math.cos(Math.PI / 3); // true thickness
  assert.equal(c.length, 1);
  near(c[0].to - c[0].from, t / Math.abs(s * Math.sin(Math.PI / 3) + s * Math.cos(Math.PI / 3)), 1e-6);
  assert.deepEqual(barrenHoles(m, [{ hole_id: "INC", pts }], { veinRows: [], loggedRows: [log("INC")], used: built }).barren, ["INC"]);
});

test("fans from three pads: three groups, and the Search that is named joins them, no shorter one", () => {
  // each fan: holes 20 m apart in two rows 10 m apart; the pads' nearest holes are 80 m apart
  const fans = [0, 1, 2].flatMap((k) => [0, 20, 40].flatMap((y) => [0, 10].map((x) => cut(`DH-${k}-${x}-${y}`, k * 90 + x, y)))), m = build(fans), g = holeGroups(m), p = veinVolumeParts(m);
  assert.ok(m.grid.searchRadius < 40, String(m.grid.searchRadius));
  assert.equal(g.n, 3); near(g.joinReach, Math.hypot(80, 20) / 2, 1e-9); // 41.2 m covers the ground across; at 40 m the reaches of two pads only touch
  near(p.between, 3 * 10 * 40 * T, 1e-3); // only the ground inside each fan: why no split is shown
  assert.equal(holeGroups(build(fans, { searchRadius: 39.9 })).n, 3);
  const joined = build(fans, { searchRadius: Math.ceil(g.joinReach) }); assert.equal(holeGroups(joined).n, 1);
  near(veinVolumeParts(joined).between, 190 * 40 * T, 1e-3);
});

test("an ordinary grid, a missing hole, one line, one hole: one group", () => {
  for (const l of [grid(4, 50, 0), grid(5, 50, 0, (i, j) => i === 2 && j === 2), [0, 50, 100].map((x) => cut(`L-${x}`, x, 0)), [cut("ONE", 0, 0)]]) assert.equal(holeGroups(build(l, { dip: 0, dipDir: 90 })).n, 1);
  const two = holeGroups(build([cut("A", 0, 0), cut("B", 300, 0)], { searchRadius: 50 })); assert.equal(two.n, 2); near(two.joinReach, 165, 1e-9);
  // an obtuse triangle across the gap: its farthest point from a corner is on the long side, 26 m from two of them
  const ob = holeGroups(build([cut("A", 0, 0), cut("B", 100, 0), cut("C", 50, 10)], { dip: 0, dipDir: 90, searchRadius: 20 })); assert.equal(ob.n, 3); near(ob.joinReach, 26, 1e-9);
});
