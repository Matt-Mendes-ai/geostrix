// #5691 — the intercepts of a section come from the holes' whole logs, so a hole that leaves the buffer inside a mineralized run gives the length
// and grade Best intercepts gives; the bars stay clipped to the buffer, and a partly-outside intercept says so.
import test from "node:test";
import assert from "node:assert/strict";
import { makeSectionPayload } from "../src/modules/viewer/sectionPayload.js";
import { buildBentPayload } from "../src/modules/viewer/bentSectionPayload.js";
import { sectionIntercepts, sectionAssayRows } from "../src/lib/sectionIntercepts.js";
import { reportIntercepts } from "../src/lib/sectionReport.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";

// a flat hole: md runs north from the line at E = x, out to y = out(md)
const trace = (hole_id, x, out, len = 60) => {
  const md = Array.from({ length: len + 1 }, (_, i) => i);
  return { hole_id, pts: md.map((m) => ({ md: m })), wx: md.map(() => x), wy: md.map(out), wz: md.map(() => 100) };
};
const samples = (hole_id, spans) => spans.map(([from, to, value]) => ({ hole_id, md: (from + to) / 2, color: "#888", label: "Au", layer: "assays", assay: { sym: "Au", from, to, value, u: "ppm" } }));
const ladder = (hole_id, a, b, value) => samples(hole_id, Array.from({ length: b - a }, (_, i) => [a + i, a + i + 1, value]));
const LINE = { a: { x: 0, y: 0 }, b: { x: 200, y: 0 } };
const payload = (traces, points, bent = null) => {
  const c = {
    tracesRef: { current: traces }, layers: {}, layerVisible: {}, customLayers: [], customVisible: {}, assays: [], assayElements: [], assayDisplayElements: [], plannedHoles: [], placedSurfaceSamples: [],
    implicitSurfaces: [], implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } }, voxelModels: [], structurePicksWithHoleAttitude: [], project: {}, terrain: null, lastLithBlock: null,
    geophysSurveys: [], layerStyles: {}, numericClip: {}, numericSymbology: {}, visibleHoles: {}, layerPrimitivesFor: (ids) => ({ intervals: [], points: points.filter((p) => ids.has(p.hole_id)).map((p) => ({ ...p })) }),
    effectiveColor: () => "#000", effectiveLabel: (v) => v, isRowVisible: () => true, pierceSurfaces: () => [], lithUnitColor: () => "#000",
  };
  return bent ? buildBentPayload(makeSectionPayload, c, bent) : makeSectionPayload(c)(LINE.a, LINE.b, 20, "s", {});
};
// Best intercepts on the whole log, asked directly
const best = (points, cutoff) => computeBestIntercepts(points.map((p) => ({ hole_id: p.hole_id, from: p.assay.from, to: p.assay.to, values: { Au: p.assay.value } })), "Au", "ppm", { Au: "ppm" }, { cutoff, maxInternalDilution: 2, minLength: 0 })
  .map((c) => [c.hole_id, +c.from, +c.to, +(+c.length).toFixed(2), +(+c.avgGrade).toFixed(6)]).sort();
const shown = (rows) => rows.map((c) => [c.hole_id, c.from, c.to, +c.length.toFixed(2), +c.grade.toFixed(6)]).sort();
const section = (p, cutoff = 1) => sectionIntercepts(sectionAssayRows(p), { cutoffs: { Au: cutoff }, holes: p.holes });

test("a run crossing the buffer's edge is Best intercepts' length and grade, and says part is outside", () => {
  const points = [...ladder("H", 0, 10, 0.1), ...ladder("H", 10, 20, 2), ...ladder("H", 20, 30, 6), ...ladder("H", 30, 60, 0.1)];
  const p = payload([trace("H", 50, (md) => md)], points);
  assert.ok(p.points.every((r) => r.assay.to <= 20 + 1e-6), "the bars stay clipped to the buffer");
  const [c] = section(p);
  assert.deepEqual(shown([c]), best(points, 1));
  assert.equal(c.text, "20.00 m @ 4 g/t Au");
  assert.equal(c.outside, true);
  assert.deepEqual([c.shownFrom, c.shownTo].map((v) => +v.toFixed(3)), [10, 20]);
});

test("one interval cut by the edge; a gap in the assays at the edge", () => {
  for (const points of [samples("H", [[0, 15, 0.1], [15, 25, 3], [25, 60, 0.1]]), [...ladder("H", 12, 19, 3), ...ladder("H", 21, 28, 3)]]) {
    const p = payload([trace("H", 50, (md) => md)], points);
    assert.deepEqual(shown(section(p)), best(points, 1));
    assert.equal(section(p)[0].outside, true);
  }
});

test("a hole leaving and entering again: one intercept, two parts inside; one wholly outside is not shown", () => {
  const out = (md) => (md <= 30 ? md : 60 - md); // out to 30 m at md 30, back by md 60
  const points = [...ladder("H", 0, 15, 0.1), ...ladder("H", 15, 45, 2), ...ladder("H", 45, 60, 0.1)];
  const p = payload([trace("H", 50, out)], points);
  const [c] = section(p);
  assert.deepEqual(shown([c]), best(points, 1));
  assert.deepEqual(c.pieces.map((x) => x.map((v) => +v.toFixed(2))), [[15, 20], [40, 45]]);
  const away = payload([trace("H", 50, (md) => md)], [...ladder("H", 0, 25, 0.1), ...ladder("H", 25, 35, 9), ...ladder("H", 35, 60, 0.1)]);
  assert.deepEqual(section(away), []);
});

test("the second cut-off: an 'including' wholly outside stays out, one inside is given as Best intercepts gives it", () => {
  const points = [...ladder("H", 0, 8, 0.1), ...ladder("H", 8, 12, 2), ...ladder("H", 12, 14, 9), ...ladder("H", 14, 24, 2), ...ladder("H", 24, 26, 8), ...ladder("H", 26, 60, 0.1)];
  const p = payload([trace("H", 50, (md) => md)], points);
  const res = reportIntercepts(sectionAssayRows(p), { sym: "Au", cutoff: 1, includeCutoff: "5", dilution: 2, minLength: 0 }, p.holes);
  assert.deepEqual(shown(res.rows), best(points, 1));
  assert.deepEqual(shown(res.rows[0].including), best(points, 5).filter((r) => r[1] < 20));
});

test("a bent section: whole logs there too", () => {
  const points = [...ladder("H", 0, 10, 0.1), ...ladder("H", 10, 40, 2), ...ladder("H", 40, 60, 0.1)];
  const p = payload([trace("H", 50, (md) => md)], points, { vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], corridor: 20 });
  assert.deepEqual(shown(section(p)), best(points, 1));
  assert.equal(section(p)[0].outside, true);
});

test("nothing cut: no second copy of the assays, and no note", () => {
  const points = [...ladder("H", 0, 20, 2)];
  const p = payload([trace("H", 50, (md) => md / 10)], points);
  assert.deepEqual(p.assayWhole, []);
  assert.ok(!section(p)[0].outside);
});
