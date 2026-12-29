// TASKS.csv #5990 — how far a shell along a surface reaches, what is said about the surface, and what a model keeps of it
import { test } from "node:test";
import assert from "node:assert/strict";
import { alongReach, alongCutField, alongPadM, nextHolesM, ALONG_REACH, ALONG_MOST } from "../src/lib/viewer/alongReach.js";
import { reachCutField } from "../src/lib/viewer/shellPlane.js";
import { alongChecks, alongGeometry, alongRecord, alongStale, alongSurfaces } from "../src/lib/alongSurface.js";
import { limitField, previewFieldOpts } from "../src/lib/viewer/shellCutPreview.js";
import { surfaceFrame, ACROSS } from "../src/lib/surfaceFrame.js";
import { surfaceThroughOre } from "../src/lib/oreSurface.js";
import { estimateDenseGrid } from "../src/lib/estimation.js";

const rng = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
function sheet(h, { from = -400, to = 400, step = 20 } = {}) {
  const n = (to - from) / step + 1, V = [], I = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) V.push(from + i * step, from + j * step, h(from + i * step, from + j * step));
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = i + n * j; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  return { vertices: Float64Array.from(V), indices: Uint32Array.from(I), across: ACROSS };
}
// upright holes at xy, 2 m composites, 3 g/t within 6 m of each height in `lodes`, 0.1 elsewhere
const holes = (xy, lodes, { deep = 100 } = {}) => xy.flatMap(([x, y], h) => { const out = []; for (let d = 0; d < 2 * deep; d += 2) { const z = deep - d - 1; out.push({ x, y, z, value: lodes.some((l) => Math.abs(z - l(x, y)) <= 6) ? 3 : 0.1, length: 2, hole_id: `H${h}`, from: d, to: d + 2 }); } return out; });
const grid = (gap, half) => { const l = []; for (let x = -half; x <= half; x += gap) for (let y = -half; y <= half; y += gap) l.push([x, y]); return l; };
const flat = () => 0, bend = (x) => 60 * Math.sin(x / 90);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

test("the distance to the next holes is the one found by trying every pair", () => {
  const r = rng(11), S = sheet(bend), F0 = surfaceFrame(S, S), xy = Array.from({ length: 40 }, () => [400 * (r() - 0.5), 400 * (r() - 0.5)]), P = holes(xy, [bend]).filter((p) => p.value > 1), F = P.map((p) => F0(p.x, p.y, p.z)), of = P.map((p) => Number(p.hole_id.slice(1)));
  const got = nextHolesM(F, of, 40, 1000, 30);
  for (let h = 0; h < 40; h++) {
    const best = new Map(); P.forEach((_, i) => { if (of[i] !== h) return; P.forEach((__, j) => { if (of[j] === h) return; const d = Math.hypot(...F[i].map((v, k) => v - F[j][k])); if (!(best.get(of[j]) <= d)) best.set(of[j], d); }); });
    near(got[h], [...best.values()].sort((a, b) => a - b).slice(0, 3).reduce((s, x) => s + x, 0) / 3, 1e-6);
  }
});

test("each hole has its own reach: longer where the drilling is wide, never over the most, and a lone far hole does not fill the gap", () => {
  const dense = grid(40, 100).map(([x, y]) => [x - 200, y]), wide = [[60, -60], [60, 60], [180, -60], [180, 60]], P = holes([...dense, ...wide, [390, 0]], [flat]), R = alongReach(P, 1, sheet(flat), { searchM: 400, cellM: 5 });
  const at = (x) => R.limits[R.points.findIndex((p) => p.x === x)];
  assert.ok(at(180) > 1.3 * at(-220), "the wide side reaches farther");
  near(R.mostM, ALONG_REACH * ALONG_MOST * R.spacingM, 1e-6);
  near(at(390), R.mostM, 1e-6);
  assert.equal(R.share, 0);
});

test("the reach is whole while the search is 1.5 times the holes' distance or more, then falls to the run; never under 1.5 cells", () => {
  const P = holes(grid(60, 180), [flat]), S = sheet(flat), of = (searchM, cellM = 5) => alongReach(P, 1, S, { searchM, cellM });
  const wide = of(500); near(of(1.5 * wide.spacingM).usualM, wide.usualM, 1e-6);
  assert.ok(of(1.2 * wide.spacingM).usualM < wide.usualM);
  assert.ok(of(1.0 * wide.spacingM).usualM <= 13, "at one hole's distance only the run is left");
  near(of(500, 40).usualM, 60);
});

test("the cut keeps what is within the reach along the surface and no more, also through the plane's own cut", () => {
  const P = holes(grid(60, 120), [bend]), S = sheet(bend), R = alongReach(P, 1, S, { searchM: 300, cellM: 5 }), nx = 50, ny = 12, nz = 40, g = { nx, ny, nz, origin: { x: -245, y: -55, z: -97 }, cellSize: { dx: 10, dy: 10, dz: 5 } }, all = new Float64Array(nx * ny * nz).fill(2);
  const { values, cut } = alongCutField(all, g, 1, R), F = surfaceFrame(S, S), Q = R.points.map((p) => F(p.x, p.y, p.z)); let out = 0;
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
    const f = F(g.origin.x + 10 * x, g.origin.y + 10 * j, g.origin.z + 5 * k), inside = Q.some((q, n) => Math.hypot(...f.map((v, a) => v - q[a])) <= R.limits[n]);
    assert.equal(values[i] >= 1, inside); if (!inside) out++;
  }
  assert.ok(cut === out && out > 1000 && out < all.length);
  assert.deepEqual(reachCutField(all, g, 1, R).values, values);
});

test("where the estimate ends inside the reach the shell ends too (it was open there), and the grid has room for the reach", () => {
  const P = holes(grid(60, 120), [flat]), S = sheet(flat), R = alongReach(P, 1, S, { searchM: 90, cellM: 5 }), nx = 50, ny = 12, nz = 12, g = { nx, ny, nz, origin: { x: -245, y: -55, z: -30 }, cellSize: { dx: 10, dy: 10, dz: 5 } }, v = new Float64Array(nx * ny * nz).fill(2);
  for (let i = 0; i < v.length; i++) if (i % nx > 30) v[i] = NaN; // no estimate east of x = 55
  const { values, cut } = alongCutField(v, g, 1, R); let touch = 0, seen = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const at = 30 + nx * (j + ny * k); if (values[at] >= 1) { seen++; if (!(values[at + 1] < 1)) touch++; } }
  assert.ok(seen > 0 && touch === 0, "a node in the shell has no missing neighbour"); assert.ok(Number.isNaN(values[45]), "ground away from the shell stays without a value"); assert.ok(cut > 0);
  assert.equal(alongPadM(25, 60, 0), 75); assert.equal(alongPadM(25, 60, 20), 103); assert.equal(alongPadM(200, 60, 5), 200); assert.equal(alongPadM(25, undefined), 25);
});

test("what is said: nothing on one lode, far ore with a second lode, a bend the holes cannot show, structures that disagree", () => {
  const xy = grid(60, 180), S = sheet(flat), said = (P, s = S, o = {}) => alongChecks(s, P, 1, o).warnings.map((w) => w.is), one = holes(xy, [flat]);
  assert.deepEqual(said(one), []);
  assert.deepEqual(said(holes(xy, [flat, () => 70])), ["far"]);
  assert.deepEqual(said(one, { ...S, bendM: 0.5 }), ["bends"]);
  const vein = (dip, n = 8, value = "VEIN") => Array.from({ length: n }, (_, h) => ({ hole_id: `H${h}`, depth: 100, value, dip, azimuth: 40 }));
  assert.deepEqual(said(one, S, { structures: vein(5) }), []);
  assert.deepEqual(said(one, S, { structures: vein(40) }), ["structures"]);
  assert.deepEqual(said(one, S, { structures: vein(40, 4) }), [], "four are too few to say it");
  assert.deepEqual(said(one, S, { structures: vein(40, 8, "bedding") }), [], "bedding is not the vein's direction");
  assert.deepEqual(said(one, S, { structures: [...vein(40), ...vein(40).map((s) => ({ ...s, dip: null }))] }), ["structures"]);
  assert.equal(alongChecks(S, one, 99).warnings.length, 0);
});

test("a model keeps the surface it followed, and knows when that surface has changed or is gone", () => {
  const s = sheet(bend), a = { id: "s1", name: "Main vein", vertices: [...s.vertices], indices: [...s.indices] }, rec = alongRecord(a, 90);
  assert.deepEqual([rec.name, rec.points, rec.alongM, rec.acrossM], ["Main vein", s.vertices.length / 3, 90, 15]);
  assert.equal(alongStale(rec, [a]), null);
  assert.equal(alongStale(JSON.parse(JSON.stringify(rec)), [JSON.parse(JSON.stringify(a))]), null, "the same after the project is saved and opened");
  assert.equal(alongStale(rec, [{ ...a, vertices: a.vertices.map((v, i) => (i === 2 ? v + 5 : v)) }]), "changed");
  assert.equal(alongStale(rec, []), "gone");
  assert.equal(alongStale(undefined, []), null);
  assert.equal(alongGeometry(a).across, ACROSS);
  assert.equal(alongGeometry(a, 90, 30).across, 3);
  assert.equal(alongGeometry(a, 90, 500).across, 1, "never farther across than along");
  assert.deepEqual(alongSurfaces([a, { ...a, id: "s2", type: "mineralization_envelope" }]).map((x) => x.id), ["s1"], "an open shell is no surface to follow");
});

test("the live cut-off preview follows the surface too", () => {
  const P = holes(grid(60, 180), [bend]), M = surfaceThroughOre(P, 1), S = { vertices: M.vertices, indices: M.indices, across: ACROSS };
  const vol = (surface) => { const o = previewFieldOpts(P, { cellSize: 10, searchRadius: 90, spacingM: 60, surface }), g = estimateDenseGrid(P, o), v = limitField({ ...g, values: g.values }, 1, P, { spacingM: 60, searchM: 90, padM: 0, plane: true, surface }); let good = 0, bad = 0, i = 0; const c = g.cellSize;
    for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let x = 0; x < g.nx; x++, i++) if (v[i] >= 1) { if (Math.abs(g.origin.z + k * c.dz - bend(g.origin.x + x * c.dx)) <= 10) good++; else bad++; } return good / (good + bad); };
  assert.ok(vol(S) > vol(null) + 0.1, `${vol(S)} against ${vol(null)}`);
});
