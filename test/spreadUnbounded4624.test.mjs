// TASKS.csv #4624 (audit of 5dd0fc2) — Math.min(...a) / Math.max(...a) passes every element as a call argument, and V8 throws
// 'Maximum call stack size exceeded' somewhere above ~120,000 of them. #371 / #3031 moved the per-sample spreads to arrMin / arrMax
// (lib/arrayStats.js); this row moved the rest whose array grows with the data (collars, stations, readings, vertices, intercepts, cells).
// Each pure function is run on 200,000 synthetic values (each of these threw before the change); the call sites inside React components
// or behind a solver too slow to feed 200,000 points are checked in the source: the spread over that array is gone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { arrMin, arrMax } from "../src/lib/arrayStats.js";
import { inferAxisWidths } from "../src/lib/blockModelCsv.js";
import { fitStationLine } from "../src/lib/dcipStations.js";
import { stringStats } from "../src/lib/designStrings.js";
import { sectionFrame, projectPierces } from "../src/lib/longSection.js";
import { fitTracePlane } from "../src/lib/pileOrder.js";
import { defaultPlannedExtent } from "../src/lib/plannedGrid.js";
import { stopeRows } from "../src/lib/stopeOutlines.js";
import { defaultPlanLevel } from "../src/lib/surfacePlan.js";
import { gridPlacement } from "../src/lib/viewer/gridGroup.js";
import { surfaceFlatElevation } from "../src/lib/viewer/surfacePlacement.js";
import { chordWidth } from "../src/lib/intrusionBody.js";
import { coreAngleThickness } from "../src/lib/veinCoreAngle.js";
import { columnNeedPx } from "../src/lib/collarTable.js";

const N = 200000;
const rnd = (i) => ((i * 7919) % 99991) / 99991; // a fixed, made-up scatter in 0..1

test("the spread really overflows at 200,000 values here, and arrMin / arrMax do not", () => {
  const a = Array.from({ length: N }, (_, i) => rnd(i));
  assert.throws(() => Math.max(...a), RangeError);
  assert.equal(arrMin(a), 0);
  assert.equal(arrMax(a), 99990 / 99991);
  // the contract every changed call site relies on: Math.min / Math.max's own answers for empty, NaN and leading values
  assert.equal(arrMin([]), Math.min());
  assert.equal(arrMax([]), Math.max());
  assert.ok(Number.isNaN(arrMax([1, NaN, 2])) && Number.isNaN(Math.max(1, NaN, 2)));
  assert.equal(Math.max(0, arrMax([])), Math.max(0, ...[]));
  assert.equal(Math.max(1e-9, arrMax([-3, -1])), Math.max(1e-9, ...[-3, -1]));
});

test("block model CSV: an axis with 200,000 distinct centres", () => {
  const sorted = Array.from({ length: N }, (_, i) => i * 5);
  const w = inferAxisWidths(sorted, 1);
  assert.equal(w.get(500), 5);
});

test("DC/IP station line: 200,000 stations", () => {
  const st = Array.from({ length: N }, (_, i) => ({ s: i * 0.5, x: 1000 + i * 0.5, y: 2000 + (rnd(i) - 0.5) * 0.2 }));
  const f = fitStationLine(st);
  assert.ok(f && f.maxResidual < 1 && f.maxAcross < 1);
});

test("design string: 200,000 vertices", () => {
  const v = Array.from({ length: N }, (_, i) => [i, rnd(i) * 10, -rnd(i + 1) * 5]);
  const s = stringStats(v, false);
  assert.deepEqual(s.box.map((x) => Math.round(x) + 0), [0, 0, -5, N - 1, 10, 0]);
});

test("long section: 200,000 pierce points", () => {
  const P = Array.from({ length: N }, (_, i) => ({ hole_id: `DH-${i}`, x: 500 + i, y: 800 + rnd(i) * 3, z: 100 - rnd(i + 3) * 50, thicknessM: 1, meanGrade: 1 }));
  const frame = sectionFrame(P, { azimuthDeg: 90 });
  assert.equal(frame.origin.x, 500);
  const out = projectPierces(P, frame);
  assert.equal(out.length, N);
});

test("pile order: a trace of 200,000 points", () => {
  const pts = Array.from({ length: N }, (_, i) => [i * 0.1, rnd(i) * 1000, -0.2 * i * 0.1 + rnd(i + 7)]);
  assert.doesNotThrow(() => fitTracePlane(pts));
});

test("planned grid: 200,000 collars", () => {
  const collars = Array.from({ length: N }, (_, i) => ({ x: 1000 + rnd(i) * 4000, y: 5000 + rnd(i + 11) * 2000 }));
  const e = defaultPlannedExtent(collars);
  assert.ok(e);
});

test("stope rows: a stope outline of 200,000 vertices", () => {
  const outline = Array.from({ length: N }, (_, i) => [rnd(i) * 30, rnd(i + 5) * 12]);
  const rows = stopeRows({ levels: [{ rl: 100, top: 120, stopes: [{ columns: 4, tonnes: 1000, grade: 2, outline }] }] }, "g/t");
  assert.equal(rows.length, 1);
});

test("surface plan: a block model with 200,000 distinct cell levels", () => {
  const cells = Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, z: i * 0.001, value: 1 }));
  assert.ok(Number.isFinite(defaultPlanLevel({ cells })));
});

test("grid placement and the surface's flat elevation: 200,000 collars", () => {
  const collars = Array.from({ length: N }, (_, i) => ({ hole_id: `DH-${i}`, x: 1000 + (i % 500) * 50, y: 5000 + Math.floor(i / 500) * 50, z: 300 + rnd(i) * 40 }));
  assert.equal(gridPlacement(collars).top, 300 + 40 * (99990 / 99991));
  assert.doesNotThrow(() => surfaceFlatElevation(collars, [], true));
});

test("intrusion body: the chord width of a ring with 200,000 vertices", () => {
  const ring = Array.from({ length: N }, (_, i) => { const a = (2 * Math.PI * i) / N; return [100 * Math.cos(a), 100 * Math.sin(a)]; });
  assert.ok(Math.abs(chordWidth(ring, 0) - 200) < 60);
});

test("vein core angle: 200,000 intercepts", () => {
  const intercepts = Array.from({ length: N }, (_, i) => ({ holeId: `DH-${i}`, from: 10, to: 12 }));
  const rows = intercepts.map((x) => ({ hole_id: x.holeId, from: 10, to: 12, TCA: 30 }));
  const r = coreAngleThickness(intercepts, null, [{ name: "Veins", rows }]);
  assert.equal(r?.n, N);
  assert.ok(Math.abs(r.max - 1) < 1e-9);
});

test("a table column's width: 200,000 result rows", () => {
  const cells = Array.from({ length: N }, (_, i) => `DH-23-${String(i).padStart(6, "0")}`);
  assert.ok(Math.abs(columnNeedPx("Hole", cells, 10, (s) => s.length) - (12 + 2 * 5) * 1.015) < 1e-9);
});

// call sites in components, the Viewer, async fetches, or functions too slow to feed 200,000 points (a thin-plate solve, an O(n²)
// nearest-neighbour pass): the spread over that population is gone from the source
const code = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join("\n");
const GONE = {
  "components/InversionPanel.jsx": [/Math\.(min|max)\(\.\.\.fin\)/],
  "components/DesignLinesPane.jsx": [/Math\.(min|max)\(\.\.\.collarZs\)/],
  "components/FenceDiagramModal.jsx": [/Math\.max\(0, \.\.\.Object\.values\(slots\)\)/, /Math\.max\(\.\.\.panel\.holes/],
  "components/GradeEstimationModal.jsx": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/, /Math\.min\(\.\.\.cs\.filter/],
  "components/GradeThicknessModal.jsx": [/Math\.max\(1e-9, \.\.\.P\.map/],
  "components/MtSoundingsPane.jsx": [/Math\.(min|max)\(\.\.\.(lpAll|freqs)\)/],
  "components/PitDesignPane.jsx": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/],
  "components/PredictivePanel.jsx": [/Math\.max\(\.\.\.sv\)/],
  "components/SurfaceMappingPanel.jsx": [/Math\.(min|max)\(\.\.\.held\.map/, /Math\.(min|max)\(\.\.\.rep\.lateStart/],
  "components/SurfaceQaqcPanel.jsx": [/Math\.(min|max)\(\.\.\.(vals|all)\)/],
  "components/SurveyPlannerPanel.jsx": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/],
  "components/CatchmentsPanel.jsx": [/Math\.max\(0, \.\.\.lines\.map/],
  "lib/dcip3d.js": [/Math\.(min|max)\(\.\.\.flat\)/],
  "lib/dcipArray.js": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/],
  "lib/drillPlan.js": [/Math\.(min|max)\(\.\.\.shown\)/],
  "lib/dumpDesign.js": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/],
  "lib/explicitSurface.js": [/Math\.(min|max)\(\.\.\.[UVW]\)/],
  "lib/intrusionBody.js": [/Math\.(min|max)\(\.\.\.(topZ|k|across)\)/],
  "lib/pitDesign.js": [/Math\.max\(\.\.\.sizes\)/],
  "lib/srtmFetch.js": [/Math\.(min|max)\(\.\.\.(xs|ys)\)/],
  "lib/surveyPlan.js": [/Math\.(min|max)\(\.\.\.(xs|ys|as)\)/],
  "lib/wireframe.js": [/Math\.min\(\.\.\.plans\.flatMap/],
  "lib/sectionMapsBuild.js": [/\.\.\.ds\)/],
  "lib/striplogSvg.js": [/Math\.max\(1e-9, \.\.\.rows\.map/],
  "modules/RasterModule.jsx": [/Math\.(min|max)\(\.\.\.d\.depth\)/],
  "modules/viewer/drillLines.js": [/Math\.(min|max)\(\.\.\.along\)/],
  "modules/viewer/modellingRuns.js": [/Math\.(min|max)\(\.\.\.v\)/],
  "modules/ViewerModule.jsx": [/Math\.(min|max)\(\.\.\.box\.map/],
};
test("no spread over a growing population at the call sites #4624 moved", () => {
  const left = [];
  for (const [f, res] of Object.entries(GONE)) { const c = code(f); for (const re of res) if (re.test(c)) left.push(`${f}: ${re}`); }
  assert.deepEqual(left, [], "use arrMin / arrMax (lib/arrayStats.js)");
});
