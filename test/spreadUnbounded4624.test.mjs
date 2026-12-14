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
import { linkPlanOutlines } from "../src/lib/wireframe.js"; // #4661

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

// TASKS.csv #4661 (Codex batch 06, GS-39) — the regression cases its review gave for the two lib sites #4624 moved
test("#4661 design string: 200,000 vertices [i, 2i, 0] give the box [0, 0, 0, 199999, 399998, 0]", () => {
  const v = Array.from({ length: N }, (_, i) => [i, 2 * i, 0]);
  const s = stringStats(v, false);
  assert.equal(s.n, N);
  assert.deepEqual(s.box, [0, 0, 0, 199999, 399998, 0]);
  // finite filtering and the empty answer as before
  const f = stringStats([[NaN, 0, 0], [1, 2, 3], [Infinity, 1, 1], null, [4, 5, 6], [7, 8, null]]);
  assert.equal(f.n, 2);
  assert.deepEqual(f.box, [1, 2, 3, 4, 5, 6]);
  assert.equal(stringStats([]).box, null);
  assert.equal(stringStats(null).box, null);
});

const circle = (n, r, rl, name = `P${rl}`, nanAt = -1) => ({ name, rl, points: Array.from({ length: n }, (_, i) => ({ x: i === nanAt ? NaN : 1000 + r * Math.cos((2 * Math.PI * i) / n), y: 5000 + r * Math.sin((2 * Math.PI * i) / n) })) });
test("#4661 linking plans: two 100,000-point outlines get past the initial minimum (checked apart from the triangulation)", () => {
  // the same name and level stop the link at its first refusal, which comes after the minimum over every point and before the
  // self-crossing check (slow at this size): the spread threw RangeError here, before any refusal
  assert.throws(() => linkPlanOutlines([circle(100000, 50, 100, "A"), circle(100000, 60, 100, "A")]), (e) => !(e instanceof RangeError) && /Give each branch its own name/.test(e.message));
});
test("#4661 linking plans: the triangulation, a non-finite point and no plans answer as before", () => {
  const w = linkPlanOutlines([circle(1000, 50, 100), circle(1000, 60, 120)]); // values recorded from master 5dd0fc2
  assert.equal(w.indices.length / 3, 508);
  assert.equal(w.positions.length / 3, 256);
  assert.equal(arrMin(Array.from({ length: w.positions.length / 3 }, (_, i) => w.positions[i * 3])), 940);
  assert.throws(() => linkPlanOutlines([circle(20, 50, 100, "P100", 3), circle(20, 60, 120)]), /all its points in one place/);
  assert.throws(() => linkPlanOutlines([]), /At least two sections/);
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

// GS-09 (the audit's report): empty and constant arrays too. Each expected answer below is what the code gave before the change (run on
// master 5dd0fc2 beside this branch: 60 empty / one-value / constant / mixed inputs over 20 changed functions, all identical).
test("arrMin / arrMax answer as the spread did: empty, one value, constant, NaN, infinities, null, numeric text, typed arrays", () => {
  const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || a === b; // a === b: -0 and 0 alike (Math.min(0, -0) is -0, arrMin 0; no call site tells them apart)
  const cases = [[], [5], [7, 7, 7], [3, -2, 9], [1, NaN, 2], [Infinity, -Infinity, 0], [null, 4], ["3", "12"], [undefined], Float64Array.from([2, 8, -1]), new Array(1000).fill(-4.5)];
  for (const a of cases) {
    assert.ok(same(arrMin(a), Math.min(...a)), `min of ${String(a).slice(0, 30)}`);
    assert.ok(same(arrMax(a), Math.max(...a)), `max of ${String(a).slice(0, 30)}`);
  }
  const big = new Array(N).fill(3.25); // constant and large
  assert.equal(arrMin(big), 3.25);
  assert.equal(arrMax(big), 3.25);
});

test("the changed functions on empty and constant input give the answers they gave before", () => {
  assert.equal(inferAxisWidths([], 1).size, 0);
  assert.deepEqual([...inferAxisWidths([0, 5, 10, 15, 20], 1).values()], [5, 5, 5, 5, 5]);
  assert.equal(fitStationLine([]), null);
  assert.equal(fitStationLine([{ s: 0, x: 1, y: 2 }, { s: 0, x: 1, y: 2 }, { s: 0, x: 1, y: 2 }]), null);
  assert.equal(stringStats([]).box, null);
  assert.deepEqual(stringStats([[1, 2, 3], [1, 2, 3], [1, 2, 3]], true).box, [1, 2, 3, 1, 2, 3]);
  assert.deepEqual(sectionFrame([]), { error: "few" });
  assert.deepEqual(sectionFrame([{ x: 1, y: 1, z: 1 }, { x: 1, y: 1, z: 1 }], { azimuthDeg: 45 }).origin, { x: 1, y: 1 });
  assert.equal(fitTracePlane(Array.from({ length: 8 }, () => [5, 5, 5])), null);
  assert.equal(defaultPlannedExtent([]), null);
  assert.deepEqual(defaultPlannedExtent([{ x: 5, y: 5 }, { x: 5, y: 5 }]), { xmin: -195, ymin: -195, xmax: 205, ymax: 205 });
  assert.equal(defaultPlanLevel({ cells: [] }), null);
  assert.equal(defaultPlanLevel({ cells: [{ x: 0, y: 0, z: 5, value: 1 }, { x: 1, y: 0, z: 5, value: 1 }] }), 5);
  assert.equal(gridPlacement([]), null);
  assert.equal(gridPlacement([{ x: 1, y: 1, z: 300 }, { x: 1, y: 1, z: 300 }]).top, 300);
  assert.equal(surfaceFlatElevation([], [], true), 0);
  assert.equal(surfaceFlatElevation([{ z: NaN }, { z: NaN }], [], true), 0);
  assert.equal(surfaceFlatElevation([{ z: 7 }, { z: 7 }], [], true), 7);
  assert.equal(chordWidth([[0, 0], [0, 0], [0, 0]], 0), 0);
  assert.equal(coreAngleThickness([], null, [{ name: "V", rows: [{ hole_id: "DH-1", from: 1, to: 2, TCA: 40 }] }]), null);
  const two = coreAngleThickness([{ holeId: "DH-1", from: 1, to: 2 }, { holeId: "DH-2", from: 1, to: 2 }], null, [{ name: "V", rows: [{ hole_id: "DH-1", from: 1, to: 2, TCA: 40 }, { hole_id: "DH-2", from: 1, to: 2, TCA: 40 }] }]);
  assert.ok(two.min === two.max && Math.abs(two.max - Math.sin((40 * Math.PI) / 180)) < 1e-12);
  assert.ok(Math.abs(columnNeedPx("Hole", [], 10, (s) => s.length) - 14 * 1.015) < 1e-9);
  assert.ok(Math.abs(columnNeedPx("Hole", ["DH-23-001", "DH-23-001"], 10, (s) => s.length) - 19 * 1.015) < 1e-9);
  // an outline with no vertices exported Infinity / -Infinity as its box before, and still does (kept identical; never made by the stope tool)
  const empty = stopeRows({ levels: [{ rl: 100, stopes: [{ columns: 1, tonnes: 10, grade: 1, outline: [] }] }] }, "g/t")[0];
  assert.deepEqual([empty.min_x, empty.max_x], [Infinity, -Infinity]);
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
