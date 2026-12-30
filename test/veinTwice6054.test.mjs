// TASKS.csv #6054 — a hole that cuts one sheet twice (lib/veinPieces.js): thin waste bands inside the solid and counted, two veins that fold together as two
// curved sheets, everything else as before. Made-up veins: 25 holes 50 m apart; the run itself is in test/modellingRuns4107.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { veinPieces, joinBands, isVeinSet } from "../src/lib/veinPieces.js";
import { foldShape, foldTest, normalOf } from "../src/lib/sheetedPlanes.js";
import { holesTwice } from "../src/lib/veinSheets.js";
import { veinVolumeParts } from "../src/lib/veinExtent.js";
import { buildVeinModel } from "../src/lib/vein.js";

// off: degrees from square to a flat vein; cuts(x, y): [[top, bottom], ...] in elevation
const drill = (cuts, off = 0) => { const l = [], a = (off * Math.PI) / 180; for (let x = 0; x <= 200; x += 50) for (let y = 0; y <= 200; y += 50) { const at = (z) => ({ x: x + (500 - z) * Math.tan(a), y, z }); for (const [t, b] of cuts(x, y)) l.push({ holeId: `H${x}_${y}`, from: (600 - t) / Math.cos(a), to: (600 - b) / Math.cos(a), hw: at(t), fw: at(b) }); } return l; };
const pieces = (list, { size = {}, isRock = () => true, build = buildVeinModel } = {}) => veinPieces({ model: buildVeinModel(list, size) }, list, { build, size, isRock });
const mid = (i) => ({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 });
// the share of the logged metres inside the solids
const inside = (made, logged) => { let all = 0, n = 0; for (const c of logged) for (let k = 0; k < 20; k++) { const s = (k + 0.5) / 20, p = { x: c.hw.x + (c.fw.x - c.hw.x) * s, y: c.hw.y + (c.fw.y - c.hw.y) * s, z: c.hw.z + (c.fw.z - c.hw.z) * s }, L = c.to - c.from; all += L;
  if (made.some(({ model: { field: f } }) => { const q = f.toLocal(p), a = (q.u - f.uMin) / f.du, b = (q.v - f.vMin) / f.dv, i = Math.min(f.nu - 2, Math.floor(a)), j = Math.min(f.nv - 2, Math.floor(b)); if (i < 0 || j < 0) return false; const e = j * f.nu + i, x = a - i, y = b - j, g = (z) => (1 - x) * (1 - y) * z[e] + x * (1 - y) * z[e + 1] + (1 - x) * y * z[e + f.nu] + x * y * z[e + f.nu + 1]; return Math.abs(q.w - g(f.w)) <= g(f.t) / 2 + 1e-6; })) n += L; } return n / all; };
const total = (made) => made.reduce((s, p) => s + veinVolumeParts(p.model).total, 0);
const one = () => [[505, 495]], band = () => [[505, 500.5], [499, 495]], two = () => [[515, 505], [495, 485]];
const folded = (f, m) => (x, y) => f(x, y).map((c) => c.map((z) => z + m * Math.cos(((x - 100) / 100) * Math.PI)));

test("a waste band in every hole: one solid with all the logged vein, and the waste in it measured", () => {
  for (const off of [0, 15]) {
    const list = drill(band, off), [p, ...more] = pieces(list); assert.equal(more.length, 0);
    assert.ok(inside([p], list) > 0.999); assert.equal(p.used.length, 25); assert.deepEqual(p.twice, []);
    assert.equal(p.bands.holes.length, 25); assert.ok(Math.abs(p.bands.share - 0.15) < 1e-6, String(p.bands.share)); // 1.5 of 10 m
    const whole = pieces(drill(one, off))[0].model; assert.ok(Math.abs(veinVolumeParts(p.model).total / veinVolumeParts(whole).total - 1) < 5e-4, "the solid of the vein with no band in it");
  }
});

test("a band in one row of holes: the same solid, flat or folded, with that row's waste", () => {
  const some = (x, y) => (x === 100 ? band() : one());
  for (const f of [(g) => g, (g) => folded(g, 30)]) { const list = drill(f(some)), [p, ...more] = pieces(list); assert.equal(more.length, 0); assert.ok(inside([p], list) > 0.97); assert.equal(p.bands.holes.length, 5); assert.ok(p.bands.share > 0.02 && p.bands.share < 0.05); assert.deepEqual(p.twice, []); }
});

test("two veins that fold together are two curved sheets, 30 m of fold or 12, in any order of the rows", () => {
  for (const m of [30, 12]) {
    const list = drill(folded(two, m)), made = pieces(list); assert.equal(made.length, 2, `${m} m`); assert.ok(made.every((p) => p.folded && p.byRock && !p.set && !p.model.plane.planar && p.used.length >= 23)); // a fold that is no parabola leaves a cut or two with the other sheet
    assert.ok(inside(made, list) > 0.9, `${m} m: ${inside(made, list)}`); assert.ok(total(made) > 1.8 * total(pieces(drill(folded(one, m)))));
    const back = pieces([...list].reverse()); assert.deepEqual(back.map((p) => new Set(p.used.map((i) => `${i.holeId}@${i.from}`))), made.map((p) => new Set(p.used.map((i) => `${i.holeId}@${i.from}`))));
  }
});

test("what does not cut a sheet twice is built as it was: flat, folded, two flat sheets, and holes with other rock between that are too few", () => {
  const flat = drill(one, 15), [p] = pieces(flat), m = buildVeinModel(flat, {}), g = buildVeinModel(flat, { cellSize: m.grid.cellSize, searchRadius: m.grid.searchRadius, dip: m.plane.dip, dipDir: m.plane.dipDir, planar: true });
  assert.deepEqual(p.model.solid, g.solid); assert.equal(p.bands, undefined); assert.equal(p.used, flat);
  const bent = drill(folded(one, 30)), [q] = pieces(bent); assert.deepEqual([q.folded, q.used, q.bands], [true, bent, undefined]); assert.deepEqual(q.model.solid, buildVeinModel(bent, {}).solid);
  const pair = pieces(drill(two)); assert.equal(pair.length, 2); assert.ok(pair.every((s) => s.model.plane.planar && !s.folded && !s.bands));
  const few = drill((x, y) => (x === 100 ? two() : [[515, 505]])), made = pieces(few); assert.equal(made.length, 1); assert.equal(made[0].twice.length, 5); assert.equal(made[0].used, few);
});

test("a vein set is known by its cuts as logged: joining them never lets one through", () => {
  let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, list = drill(() => { const z = []; for (let k = 0, t = 520 + 5 * rnd(); k < 5; k++, t -= 0.2 + rnd()) z.push([t, (t -= 0.4)]); return z; });
  assert.ok(joinBands(list, [0, 0, 1]).length < 0.5 * list.length, "most would join"); const made = pieces(list);
  assert.ok(made.every((p) => p.set && !p.bands)); assert.deepEqual(made.map((p) => p.used.length).reduce((a, b) => a + b, 0), list.length);
  assert.equal(isVeinSet({ plane: { rmsOffPlane: 6 }, thickness: { trueMean: 0.1 } }, list.slice(0, 1)), true); assert.equal(isVeinSet({ plane: { rmsOffPlane: 4 }, thickness: { trueMean: 0.1 } }, list.slice(0, 1)), false);
});

test("joined: rock under 1 m, or under half the vein; not wider, not two holes, not a second pass far down a hole that runs along the vein; the order is kept", () => {
  const n = (gap, t = 5) => joinBands(drill(() => [[500 + gap / 2 + t, 500 + gap / 2], [500 - gap / 2, 500 - gap / 2 - t]]), [0, 0, 1]).length;
  assert.deepEqual([n(0.5, 0.5), n(0.95, 0.5), n(1.1, 0.6), n(2.4), n(2.6)], [25, 25, 50, 25, 50]);
  const p = (holeId, from, to, x, z) => ({ holeId, from, to, hw: { x, y: 0, z }, fw: { x: x + to - from, y: 0, z: z - 0.4 } });
  assert.equal(joinBands([p("A", 10, 20, 0, 500), p("A", 60, 70, 50, 499.6)], [0, 0, 1]).length, 2);
  const list = [p("B", 5, 8, 0, 500), p("A", 14, 18, 4.5, 500), p("A", 10, 13.5, 0, 500.2), p("A", 18.2, 20, 9, 500)], j = joinBands(list, [0, 0, 1]);
  assert.deepEqual(j.map((i) => [i.holeId, i.from, i.to, i.parts?.length]), [["B", 5, 8, undefined], ["A", 10, 20, 3]]); assert.equal(j[0], list[0]); assert.equal(list[2].to, 13.5, "the log's own cuts are not changed");
});

// Matt, 2026-12-29: "Yes" to: never a waste band thicker than the vein on both sides of it put together (WA Gold PO, 0.3 m³ of centimetre cuts, became 3.6 m³)
test("not joined: a band thicker than the two cuts beside it put together, by the 1 m limit or by half the vein; as thick as them is joined", () => {
  const n = (top, gap, low) => joinBands(drill(() => [[500 + top, 500], [500 - gap, 500 - gap - low]]), [0, 0, 1]).length;
  assert.deepEqual([n(0.04, 0.7, 0.05), n(0.3, 0.7, 0.4), n(0.3, 0.71, 0.4), n(0.1, 0.4, 0.3), n(3, 0.9, 0.02)], [50, 25, 50, 25, 25]);
  const thin = drill(() => [[500.04, 500], [499.3, 499.25]]), [p, ...more] = pieces(thin), was = pieces(thin, { build: buildVeinModel, isRock: () => true })[0]; assert.equal(more.length, 0);
  assert.equal(p.bands, undefined); assert.equal(p.used, thin); assert.deepEqual(p.model.solid, was.model.solid); assert.ok(veinVolumeParts(p.model).total < 0.06 * 300 * 300, "a vein of centimetres stays one");
  // thick holes all round make half the vein a wide limit: 7 m between cuts of 0.3 and 1.1 m is still no band
  const wide = drill((x, y) => (x === 100 && y === 100 ? [[510, 509.7], [502.7, 501.6]] : [[520, 500]])); assert.equal(joinBands(wide, [0, 0, 1]).length, 26);
});

test("three cuts in a row: each band is asked of the two cuts beside it, the same from both ends of the hole and in any order of the rows", () => {
  const run = (w) => { let z = 0; const l = []; w.forEach((d, k) => { if (k % 2 === 0) l.push({ holeId: "A", from: z, to: z + d, hw: { x: 0, y: 0, z: -z }, fw: { x: 0, y: 0, z: -z - d } }); z += d; }); return l; };
  const got = (l) => joinBands(l, [0, 0, 1]).map((i) => i.parts?.length || 1), both = (...w) => { const a = got(run(w)); assert.deepEqual(got(run([...w].reverse())), [...a].reverse(), w.join(" ")); assert.deepEqual(got([...run(w)].reverse()).sort(), [...a].sort()); return a; };
  assert.deepEqual(both(0.4, 0.7, 0.3, 0.6, 0.3), [3]); // 0.7 of 0.7, 0.6 of 0.6
  assert.deepEqual(both(0.4, 0.5, 0.3, 0.8, 0.3), [2, 1]); // 0.8 of 0.6: not joined, though the two above make 0.7 with the last 1.0
  assert.deepEqual(both(0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1), [1, 1, 1, 1, 1]); // 0.5 m of vein in all, 2 m of waste
  assert.deepEqual(both(5, 0.9, 0.1, 0.9, 5), [3]);
});

test("the fold's own shape: a quadratic gives itself back; points on one line give none", () => {
  const f = (p) => 0.002 * p.x * p.x - 0.1 * p.y, pts = drill(one).map(mid).map((p) => ({ ...p, z: f(p) })), g = foldShape(pts, [0, 0, 1]), d = pts.map((p) => g(p) - f(p));
  assert.ok(Math.max(...d) - Math.min(...d) < 1e-6); assert.equal(foldShape([0, 1, 2, 3, 4, 5, 6, 7].map((x) => ({ x, y: 0, z: x })), [0, 0, 1]), null);
  const l = drill(folded(two, 30)); assert.equal(foldTest(l.map(mid), normalOf(0, 0)).folded, true); assert.equal(holesTwice(l, [0, 0, 1]).length, 25);
});
