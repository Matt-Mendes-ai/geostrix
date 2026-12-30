// TASKS.csv #5990 — the hole-out check along a surface GeoStrix drew through the ore: it is drawn again without each left-out hole, or the figure says it was not;
// and the caution for a second lode beside the one that surface goes through.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { crossValidate, CROSSVAL_REMAKE_HOLES } from "../src/lib/estimation.js";
import { surfaceThroughOre } from "../src/lib/oreSurface.js";
import { alongChecks, alongGeometry, madeSurface } from "../src/lib/alongSurface.js";
import { crossValSettings, crossValStats, holeOutLine, holeOutRecord, sawAll, SURFACE_ALL, SURFACE_EACH } from "../src/lib/crossValRows.js";

const rng = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
// upright holes 60 m apart through a sheet z = h(x, y), a sample every 3 m; second: another sheet that far above it, in the holes where `where` says so
function samples(h, { half = 210, gap = 60, second = 0, where = () => true, thick = 5, seed = 3, stray = 0 } = {}) {
  const u = rng(seed), out = [];
  for (let x = -half; x <= half; x += gap) for (let y = -half; y <= half; y += gap) {
    const X = x + 8 * u(), Y = y + 8 * u(), top = h(X, Y) + 90;
    for (let k = 0; k < 60; k++) { const z = top - 3 * k - 1.5, d = z - h(X, Y), ore = Math.abs(d) <= thick || (second && where(X, Y) && Math.abs(d - second) <= thick) || u() < stray; out.push({ x: X, y: Y, z, value: ore ? 2 + 2 * u() : 0.1 + 0.1 * u(), hole_id: `H${x}_${y}`, from: 3 * k, to: 3 * k + 3, length: 3 }); }
  }
  return out;
}
const bend = (x, y) => 45 * Math.sin(x / 70) + 20 * Math.cos(y / 80), along = (pts, more = {}) => { const s = surfaceThroughOre(pts, 1); return { vertices: s.vertices, indices: s.indices, across: 6, made: { grade: 1 }, ...more }; };
const base = { method: "idw2", searchRadius: 90, minSamples: 2, maxSamples: 12 }, rmse = (r) => crossValStats(r.actual, r.estimate).rmse;

test("each left-out hole is estimated along the surface drawn without it, as by hand", () => {
  const pts = samples(bend), surface = along(pts), r = crossValidate(pts, { ...base, surface });
  assert.equal(r.surfaceMade, "each"); assert.equal(r.keptSurface, undefined); assert.equal(sawAll(r), false);
  // one hole by hand: the surface of the others, and the check over that surface as one picked
  const hole = r.holeIds[0], s = surfaceThroughOre(pts.filter((p) => p.hole_id !== hole), 1), hand = crossValidate(pts, { ...base, surface: { vertices: s.vertices, indices: s.indices, across: 6 } });
  let n = 0; r.holeIds.forEach((h, k) => { if (h !== hole) return; const j = hand.holeIds.findIndex((g, i) => g === h && hand.xyz[3 * i + 2] === r.xyz[3 * k + 2]); assert.equal(r.estimate[k], hand.estimate[j]); n++; }); assert.ok(n > 10);
  // the surface that knew the hole reads better: the reason for all this
  const knew = crossValidate(pts, { ...base, surface: { ...surface, made: undefined } }); assert.equal(knew.surfaceMade, undefined); assert.ok(rmse(knew) < rmse(r), `${rmse(knew)} against ${rmse(r)}`);
});

test("a hole with no ore, or a surface that was picked, changes nothing", () => {
  const pts = samples(bend), poor = pts.filter((p) => p.hole_id === "H-210_-210").map((p) => ({ ...p, value: 0.1 })), all = [...pts.filter((p) => p.hole_id !== "H-210_-210"), ...poor], surface = along(all);
  const r = crossValidate(all, { ...base, surface }), picked = crossValidate(all, { ...base, surface: { ...surface, made: undefined } });
  assert.equal(r.surfaceMade, "each"); let n = 0; r.holeIds.forEach((h, k) => { if (h === "H-210_-210") { n++; const j = picked.holeIds.findIndex((g, i) => g === h && picked.xyz[3 * i + 2] === r.xyz[3 * k + 2]); assert.equal(r.estimate[k], picked.estimate[j]); } }); assert.ok(n > 0);
  assert.deepEqual(crossValSettings({ opts: base }, { searchAlong: { name: "S", alongM: 90, acrossM: 15 } }, 0, picked)[0].match(/along the surface.*/)[0], 'along the surface "S", 90 m along it and 15 m across');
});

test("log10 grades are judged in data units", () => {
  const pts = samples(bend), surface = along(pts), r = crossValidate(pts.map((p) => ({ ...p, value: Math.log10(p.value) })), { ...base, log10: true, surface });
  assert.equal(r.surfaceMade, "each");
});

test("it says so when the surface is not drawn again: another element, other samples, too many holes", () => {
  const pts = samples(bend), surface = along(pts), how = (p, s) => crossValidate(p, { ...base, surface: s, maxGroups: 3 }).surfaceMade;
  assert.equal(how(pts, { ...surface, made: { grade: null } }), "all");
  assert.equal(how(pts, { ...surface, vertices: surface.vertices.map((v, i) => (i % 3 === 2 ? v + 12 : v)) }), "all"); // moved since
  const many = samples(bend, { half: 330, gap: 30 }); assert.ok(new Set(many.map((p) => p.hole_id)).size > CROSSVAL_REMAKE_HOLES); assert.equal(how(many, { ...surface }), "all");
  assert.equal(sawAll({ surfaceMade: "all" }), true); assert.equal(sawAll({ surfaceMade: "each", keptSurface: 2 }), true); assert.equal(sawAll({}), false);
});

test("five holes in ore: without one there is no surface, so the full one is kept and it says so", () => {
  const all = samples((x) => 0.2 * x, { half: 60 }), keep = new Set(["H-60_-60", "H60_-60", "H-60_60", "H60_60", "H0_0"]), pts = all.map((p) => (keep.has(p.hole_id) ? p : { ...p, value: 0.1 })), r = crossValidate(pts, { ...base, searchRadius: 150, surface: along(pts) });
  assert.equal(r.surfaceMade, "each"); assert.equal(r.keptSurface, 5); assert.equal(sawAll(r), true);
});

test("the record, the export and the CSV carry it", () => {
  const run = { opts: { method: "idw2" } }, r = { n: 10, holesScored: 2, totalHoles: 2, totalPoints: 10, rmse: 1, averageRmse: 2, correlation: 0.5 }, P = { searchAlong: { name: "S", alongM: 90, acrossM: 15 } };
  assert.equal(holeOutRecord(run, r).surface, undefined); assert.doesNotMatch(holeOutLine(holeOutRecord(run, r)), /surface/);
  assert.equal(holeOutRecord(run, { ...r, surfaceMade: "each" }).surface, SURFACE_EACH); assert.equal(holeOutRecord(run, { ...r, surfaceMade: "all" }).surface, SURFACE_ALL);
  assert.ok(holeOutLine(holeOutRecord(run, { ...r, surfaceMade: "all" })).includes(SURFACE_ALL)); assert.ok(crossValSettings(run, P, 0, { surfaceMade: "each", keptSurface: 1 })[0].includes("1 hole(s) kept the full surface"));
  const S = { params: { tool: "surface through the ore", element: "Au", unit: "g/t", cutoff: 1.2 } }; assert.deepEqual(madeSurface(S, "Au", "g/t"), { grade: 1.2 }); assert.deepEqual(madeSurface(S, "Ag", "g/t"), { grade: null }); assert.equal(madeSurface({ params: { tool: "implicit" } }, "Au", "g/t"), null);
  const read = (f) => fs.readFileSync(new URL(`../src/components/${f}`, import.meta.url), "utf8");
  assert.match(read("GradeEstimationModal.jsx"), /made: alongRun\.made/); assert.match(read("GradeEstimationCrossVal.jsx"), /sawAll\(r\) &&/); assert.match(read("GradeEstimationCheckRecord.jsx"), /k\.surface === SURFACE_ALL/);
});

test("a second lode beside the one the surface goes through is said, a lone one or stray ore is not", () => {
  const say = (pts, grade = 1) => { const s = surfaceThroughOre(pts, grade); return alongChecks(alongGeometry({ vertices: s.vertices, indices: s.indices, params: { missM: s.missM, runM: s.runM } }), pts, grade).warnings.filter((w) => w.is === "second" || w.is === "far").map((w) => w.is); };
  const two = samples(bend, { second: 32, where: (x) => x < 40 });
  assert.deepEqual(say(two), ["second"]); assert.deepEqual(say(samples(bend)), []); assert.deepEqual(say(samples(bend, { stray: 0.002 })), []);
  // a surface from elsewhere: nothing is said of its lode
  const s = surfaceThroughOre(two, 1); assert.deepEqual(alongChecks(alongGeometry({ vertices: s.vertices, indices: s.indices, params: {} }), two, 1).warnings.filter((w) => w.is === "second"), []);
});
