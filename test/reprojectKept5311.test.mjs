// TASKS.csv #5311 — "Reproject all data" and what it left in the old grid: the named interpretations' solved blocks and search ellipsoids, the fence
// series' box, the evidence overlay's typed box. Synthetic project only (a made-up cake near 56.4 N, 129.9 W).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reprojectProject, assertFreshRun } from "../src/lib/projectReproject.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { packBlock, unitBlockOf, switchInterpretation, duplicateInterpretation, interpretationsFromFile } from "../src/lib/interpretations.js";

const X = 440000, Y = 6250000;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const ELL = { enabled: true, azimuth: 30, dip: 60, major: 300, semiMajor: 150, minor: 50, minSamples: 2 };
// 10 x 10 x 4 cells of 50 m about the collars; the upper half unit 1, the lower unit 2
const block = () => packBlock({ block: { extent: [-250, 250, -250, 250, 800, 1000], resolution: [10, 10, 4], labels: ["TUF", "AND"], ids: Uint8Array.from({ length: 400 }, (_, i) => (i % 4 >= 2 ? 1 : 2)) }, origin: { x: X, y: Y, z: 0 }, title: "cake", lithoStamp: "s" });
const STACK = { units: ["TUF", "AND"], breaks: [], relation: "onlap", faults: ["surf|f1"], faultOffsets: {} };
function sample() {
  const live = emptyFields();
  live.project = { name: "T", epsg: 3156 };
  live.collars = [{ hole_id: "DH-23-001", x: X - 100, y: Y, z: 1000 }, { hole_id: "DH-23-002", x: X + 100, y: Y, z: 1000 }];
  live.structuralTrends = { trends: [{ id: "t1", name: "Fold", dipAzimuth: 120, dip: 40 }], use: { implicit: "t1" } };
  live.stratStack = STACK;
  const rec = (id, name) => ({ id, name, stack: STACK, settings: { modelResolution: 36, searchEllipsoid: ELL, modelArea: "all" }, trend: "t1", outputs: [], hidden: [], block: block() });
  live.interpretations = { active: "i1", list: [rec("i1", "With F2"), rec("i2", "Without F2")] };
  live.viewerUiState = { holeLabelMode: "none", fenceArea: { kind: "box", box: { cx: X, cy: Y, len: 400, wid: 200 } } };
  live.evidenceOverlay = { layers: [{ key: "drilled", kind: "drilled", ref: "traces", low: 0, high: 100 }], operator: "gamma", grid: { area: "box", cell: 25, box: [X - 500, Y - 500, X + 500, Y + 500] } };
  return live;
}
const moved = (live, ...a) => { const r = reprojectProject(live, ...a); return { now: { ...live, ...r.fields }, ...r }; };
const switched = (now, id) => switchInterpretation(interpretationsFromFile(now.interpretations), id, { stack: now.stratStack, settings: null, trend: now.structuralTrends.use.implicit, surfaces: [], voxels: [] });
const centreOf = (u) => [u.origin.x + (u.dims[0] * u.cell[0]) / 2, u.origin.y + (u.dims[1] * u.cell[1]) / 2];
const shift = { transform: (x, y) => [x + 1000, y - 500] };

test("#5311 a turned grid (UTM 9N -> 10N), then a switch: no solved block is left in the old coordinates, and the report names the ones dropped", () => {
  const { now, report } = moved(sample(), 3156, 3157);
  const s = switched(now, "i2"), to = s.next.list.find((r) => r.id === "i2"), u = unitBlockOf(to);
  const c = now.collars.reduce((t, h) => [t[0] + h.x / 2, t[1] + h.y / 2], [0, 0]);
  assert.ok(u === null || Math.hypot(centreOf(u)[0] - c[0], centreOf(u)[1] - c[1]) < 5, `the second one's block is ${u && Math.round(Math.hypot(centreOf(u)[0] - c[0], centreOf(u)[1] - c[1]) / 1000)} km from its holes`);
  assert.equal(u, null, "a block cannot be turned: dropped");
  assert.deepEqual(s.next.list.map((r) => [r.block, r.rerun]), [[null, true], [null, true]], "each says to run again, the active one too");
  assert.ok(report.notes.some((n) => n.includes("With F2") && n.includes("Without F2") && /again/.test(n)), report.notes.join(" | "));
});

test("#5311 a pure shift moves the block exactly, unit for unit, and nothing is dropped", () => {
  const live = sample(), before = unitBlockOf(live.interpretations.list[1]);
  const { now, report } = moved(live, 3156, 3156, shift);
  const u = unitBlockOf(switched(now, "i2").next.list[1]);
  assert.deepEqual([u.origin.x, u.origin.y, u.origin.z], [before.origin.x + 1000, before.origin.y - 500, before.origin.z]);
  assert.deepEqual([u.dims, u.cell, u.units, [...u.codes]], [before.dims, before.cell, before.units, [...before.codes]]);
  assert.ok(!now.interpretations.list.some((r) => r.rerun) && !report.notes.some((n) => /again/.test(n)));
  assert.equal(report.counts["kept models"], 2);
  assert.equal(live.interpretations.list[1].block.origin.x, X, "the project read from is not changed");
});

test("#5311 the trend is an id, turned once with the shared trends; each search ellipsoid's bearing turns as they do", () => {
  const { now } = moved(sample(), 3156, 3157);
  const s = switched(now, "i2"), turn = now.structuralTrends.trends[0].dipAzimuth - 120;
  assert.ok(Math.abs(turn) > 4, `grid north turns here (${turn})`);
  assert.equal(s.trend, "t1");
  for (const r of now.interpretations.list) {
    near(r.settings.searchEllipsoid.azimuth - 30, turn, 0.02, "ellipsoid azimuth");
    assert.deepEqual({ ...r.settings, searchEllipsoid: { ...r.settings.searchEllipsoid, azimuth: 30 } }, { modelResolution: 36, searchEllipsoid: ELL, modelArea: "all" });
  }
  const kept = moved(sample(), 3156, 3157, { rotateAzimuths: false }).now;
  assert.equal(kept.interpretations.list[1].settings.searchEllipsoid.azimuth, 30, "bearings kept when asked");
});

test("#5311 the active one: its live stack is the truth and holds no coordinates, so its copy in the list does not go stale", () => {
  const { now, fields } = moved(sample(), 3156, 3157);
  assert.ok(!("stratStack" in fields));
  assert.deepEqual(now.interpretations.list.map((r) => r.stack), [STACK, STACK]);
  assert.equal(now.interpretations.active, "i1");
});

test("#5311 the run-again mark: read from a file, not carried by a copy", () => {
  const { now } = moved(sample(), 3156, 3157), I = interpretationsFromFile(JSON.parse(JSON.stringify(now.interpretations)));
  assert.ok(I.list.every((r) => r.rerun === true));
  const next = duplicateInterpretation(I, { stack: STACK, settings: null, trend: null, surfaces: [], voxels: [] });
  assert.equal(next.list.find((r) => r.id === next.active).rerun, undefined, "a copy was never solved");
});

test("#5311 the fence series' box moves with the project; a boundary's id stays; degrees remove it and say so", () => {
  const { now } = moved(sample(), 3156, 3157), p = reprojectXY(X, Y, 3156, 3157), b = now.viewerUiState.fenceArea.box;
  near(b.cx, p.x, 0.01, "cx"); near(b.cy, p.y, 0.01, "cy"); assert.deepEqual([b.len, b.wid], [400, 200]);
  assert.equal(now.viewerUiState.holeLabelMode, "none");
  const byId = { ...sample(), viewerUiState: { fenceArea: { kind: "boundary", id: "b1" } } };
  assert.ok(!("viewerUiState" in reprojectProject(byId, 3156, 3157).fields));
  const deg = moved(sample(), 3156, 4326);
  assert.equal(deg.now.viewerUiState.fenceArea, null);
  assert.ok(deg.report.notes.some((n) => /[Ff]ence/.test(n)), deg.report.notes.join(" | "));
});

test("#5311 the evidence recipe's typed box covers the same ground in the new grid; the rest of the recipe is as it was", () => {
  const live = sample(), { now } = moved(live, 3156, 3157), [w, s, e, n] = now.evidenceOverlay.grid.box;
  for (const [dx, dy] of [[-500, -500], [500, -500], [500, 500], [-500, 500]]) {
    const p = reprojectXY(X + dx, Y + dy, 3156, 3157);
    assert.ok(p.x >= w - 0.01 && p.x <= e + 0.01 && p.y >= s - 0.01 && p.y <= n + 0.01, "a corner is outside the box");
  }
  assert.ok(e - w < 1200 && n - s < 1200, "no bigger than the turn needs");
  assert.deepEqual([now.evidenceOverlay.layers, now.evidenceOverlay.grid.cell], [live.evidenceOverlay.layers, 25]);
  const noBox = { ...sample(), evidenceOverlay: { layers: [], grid: { area: "samples", cell: 25 } } };
  assert.ok(!("evidenceOverlay" in reprojectProject(noBox, 3156, 3157).fields));
  const half = { ...sample(), evidenceOverlay: { layers: [], grid: { area: "box", cell: null, box: [X, null, null, null] } } };
  assert.deepEqual(moved(half, 3156, 3157).now.evidenceOverlay.grid.box, [null, null, null, null], "a half-typed box is not half moved");
});

test("#5311 an older project (no interpretations, no fence box, no recipe) gains no field; a camera move meanwhile does not refuse the run", () => {
  const live = { ...sample(), interpretations: null, viewerUiState: null, evidenceOverlay: null }, f = reprojectProject(live, 3156, 3157).fields;
  assert.ok(!("interpretations" in f) && !("viewerUiState" in f) && !("evidenceOverlay" in f));
  const was = sample(), run = reprojectProject(was, 3156, 3157).fields;
  assert.doesNotThrow(() => assertFreshRun(true, was, { ...was, viewerUiState: { ...was.viewerUiState, camera: { radius: 9 } } }, run));
  assert.throws(() => assertFreshRun(true, was, { ...was, viewerUiState: { ...was.viewerUiState, fenceArea: null } }, run));
  assert.throws(() => assertFreshRun(true, was, { ...was, interpretations: { ...was.interpretations } }, run));
});

test("#5311 the drillholes alone moved (a wrong CRS, or a mine grid's tie): the blocks solved from them move or go too, the typed bearings stay as the trends do", () => {
  const l = sample(), sub = { project: l.project, collars: l.collars, survey: [], layers: { structure: [] }, interpretations: l.interpretations };
  const a = reprojectProject(sub, 3156, 3156, shift).fields.interpretations.list[1];
  assert.deepEqual([unitBlockOf(a).origin.x, a.settings.searchEllipsoid.azimuth], [X - 250 + 1000, 30]);
  const c = Math.cos(0.2), s = Math.sin(0.2), mine = { transform: (x, y) => [X + c * (x - X) - s * (y - Y), Y + s * (x - X) + c * (y - Y)] };
  const b = reprojectProject(sub, 3156, 3156, mine).fields.interpretations.list[1];
  assert.deepEqual([b.block, b.rerun, b.settings.searchEllipsoid.azimuth], [null, true, 30]);
  assert.match(readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8"), /structure: live\.layers\.structure \|\| \[\] \}, interpretations: live\.interpretations/);
});

test("#5311 this session's full models belong to one load: dropped by the next (a reprojection reloads the project), kept within it", async () => {
  const { lastModels, modelsOfLoad } = await import("../src/lib/interpretations.js");
  modelsOfLoad(1); lastModels.set("i2", { origin: { x: X, y: Y, z: 0 } });
  assert.equal(modelsOfLoad(1), false); assert.ok(lastModels.has("i2"));
  assert.equal(modelsOfLoad(2), true); assert.equal(lastModels.size, 0);
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(src("../src/modules/viewer/InterpretationSync.jsx"), /modelsOfLoad\(viewerUiStateSeq\)/);
  assert.match(src("../src/modules/viewer/InterpretationSync.jsx"), /useEffect\(\(\) => \{ reloaded\.current = false; \}\);/, "a later switch in the same load keeps its models");
  assert.match(src("../src/modules/ViewerModule.jsx"), /<EvidenceOverlayPane [^\n]*key=\{viewerUiStateSeq\}/, "an open pane reads the moved recipe instead of writing its old one back");
});
