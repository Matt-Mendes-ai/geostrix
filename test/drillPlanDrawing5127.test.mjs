// TASKS.csv #5127-#5131 (Codex audit 39, GS-464 to GS-468) — the Layout drill plan drawing: a horizontal hole is not a point, a planned hole with lift / drift is
// drawn and framed along its planned trace, a partly sampled intercept is ranked over its sampled metres, and the cut-off and the assayed status read the same
// eligible rows as the intercepts. Synthetic holes and assays only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { holePlan, fitDrillPlan, turnedFrameFit, holesToFit, plannedAsCollars, allHolesSteep, pxPerMetre, PAGE_PX_PER_PAPER_M, bestInterceptGT, bestInterceptRows, traceBetween, drillPlanColouring, holeGradeValues } from "../src/lib/drillPlan.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";
import { colors } from "../src/lib/theme.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-plan5127-"));
const out = path.join(dir, "dpe.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { drillPlanDrawing, drillPlanGradeInput, drillPlanBiRule, default: DrillPlanElement } = await import(pathToFileURL(out).href);
const React = (await import("react")).default;
const { renderToStaticMarkup } = await import("react-dom/server");
test.after(() => rmSync(dir, { recursive: true, force: true }));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");

// ---- GS-464 (#5127): a zero dip is a horizontal hole, a missing dip is the vertical default
test("#5127 holePlan: dip 0 runs along the azimuth, +-90 and a missing dip are points", () => {
  const h = (dip) => holePlan({ x: 100, y: 200, azimuth: 0, dip, length: 100 });
  assert.ok(Math.abs(h(0).y1 - 300) < 1e-9 && Math.abs(h(0).x1 - 100) < 1e-9, `0 deg: ${JSON.stringify(h(0))}`);
  assert.ok(Math.abs(h(-0).y1 - 300) < 1e-9);
  for (const dip of [90, -90, undefined, null, "", NaN, "n/a"]) assert.ok(Math.abs(h(dip).y1 - 200) < 1e-6, `dip ${String(dip)} is vertical`);
  assert.ok(Math.abs(h(-60).y1 - (200 + 100 * Math.cos(Math.PI / 3))) < 1e-9, "a dipping hole is unchanged");
  assert.ok(Math.abs(h(60).y1 - h(-60).y1) < 1e-12, "dip stored positive or negative downwards");
  const east = holePlan({ x: 0, y: 0, azimuth: 90, dip: 0, length: 50 });
  assert.ok(Math.abs(east.x1 - 50) < 1e-9 && Math.abs(east.y1) < 1e-9);
});
test("#5127 the plan fit frames a horizontal hole along its length; a flat hole is not steep", () => {
  const horiz = [{ hole_id: "H", x: 0, y: 0, azimuth: 0, dip: 0, length: 1000 }];
  const fit = fitDrillPlan(horiz, 600, 400, [500, 1000, 2000, 5000, 10000]);
  assert.ok(Math.abs(fit.centre.y - 500) < 1e-9, `centre y ${fit.centre.y}`);
  assert.ok(fit.scale >= 2000, "1,000 m of hole needs a scale that holds it");
  const g = (c) => allHolesSteep([c], new Set(["H"]));
  assert.equal(g({ hole_id: "H", dip: 0, length: 100 }), false, "a horizontal hole is a line on a top-down capture");
  assert.equal(g({ hole_id: "H", dip: -90, length: 100 }), true);
  assert.equal(g({ hole_id: "H", length: 100 }), true, "no dip: drawn vertical");
  assert.equal(g({ hole_id: "H", dip: null, length: 100 }), true);
  assert.equal(g({ hole_id: "H", dip: -45, length: 100 }), false);
});

// ---- GS-465 (#5128): the planned path is a polyline along the planned trace
const planned = { name: "P-1", x: 1000, y: 2000, z: 100, azimuth: 0, dip: -70, length: 500, lift: 6, drift: 20 };
const frame = { id: "e1", type: "drillplan", w: 600, h: 800, scale: 2000, centre: { x: 1000 + 40, y: 2000 + 130 }, labels: "none", gridM: 0, showPlanned: true };
const drawn = (el, plannedHoles) => renderToStaticMarkup(React.createElement(DrillPlanElement, { el, collars: [], plannedHoles }));
const pointsOf = (svg, stroke) => [...svg.matchAll(/<polyline[^>]*?points="([^"]+)"[^>]*?stroke="([^"]+)"/g)].filter((m) => m[2] === stroke).map((m) => m[1].split(" ").map((p) => p.split(",").map(Number)));
test("#5128 a planned hole with lift / drift is drawn as a dashed polyline through the projected 3D trace", () => {
  const ppm = pxPerMetre(frame.scale);
  const want = plannedTrace(planned).map((q) => [frame.w / 2 + (q.x - frame.centre.x) * ppm, frame.h / 2 - (q.y - frame.centre.y) * ppm]);
  const chord = Math.hypot(want[want.length - 1][0] - want[0][0], want[want.length - 1][1] - want[0][1]);
  assert.ok(want.length > 5 && chord > 0);
  const svg = drawn(frame, [planned]);
  const lines = pointsOf(svg, colors.planned);
  assert.equal(lines.length, 1, "one planned polyline");
  assert.equal(lines[0].length, want.length, "every vertex of the trace");
  for (let i = 0; i < want.length; i++) { assert.ok(Math.abs(lines[0][i][0] - want[i][0]) < 1e-6 && Math.abs(lines[0][i][1] - want[i][1]) < 1e-6, `vertex ${i}`); }
  // the midpoint leaves the chord by tens of metres (the audit: 55.9 m at 500 m)
  const mid = lines[0][Math.floor(lines[0].length / 2)], a = lines[0][0], b = lines[0][lines[0].length - 1];
  const off = Math.abs((b[0] - a[0]) * (a[1] - mid[1]) - (a[0] - mid[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1]) / ppm;
  assert.ok(off > 15, `${off.toFixed(1)} m off the chord`);
  assert.match(svg, new RegExp(`<polyline[^>]*stroke="${colors.planned}"[^>]*stroke-dasharray=`), "in the planned dash style");
});
test("#5128 a planned hole without lift or drift stays a straight dashed line", () => {
  const svg = drawn(frame, [{ ...planned, lift: 0, drift: 0 }]);
  assert.equal(pointsOf(svg, colors.planned).length, 0);
  assert.match(svg, new RegExp(`<line[^>]*stroke="${colors.planned}"[^>]*stroke-dasharray=`));
});

// ---- GS-466 (#5129): fit and turned-frame fit frame the planned trace, not its chord
test("#5129 Fit the holes keeps every vertex of a deviated planned hole inside the frame", () => {
  const w = 400, h = 600, presets = [500, 1000, 2000, 2500, 5000, 10000];
  const margin = (side) => Math.min(0.06 * side, (5 * PAGE_PX_PER_PAPER_M) / 1000);
  const check = (cs, ww, hh, el = {}) => {
    const fit = fitDrillPlan(cs, ww, hh, presets);
    const ppm = pxPerMetre(fit.scale);
    for (const q of plannedTrace(planned)) {
      const px = ww / 2 + (q.x - fit.centre.x) * ppm, py = hh / 2 - (q.y - fit.centre.y) * ppm;
      assert.ok(px >= margin(ww) - 1e-6 && px <= ww - margin(ww) + 1e-6, `x ${px.toFixed(1)} in ${ww}`);
      assert.ok(py >= margin(hh) - 1e-6 && py <= hh - margin(hh) + 1e-6, `y ${py.toFixed(1)} in ${hh}`);
    }
    return fit;
  };
  check(plannedAsCollars([planned]), w, h);
  check(plannedAsCollars([planned]), h, w); // the frame turned
  check(holesToFit({}, [], [planned]), w, h);
  // a straight planned hole is as before
  const straight = fitDrillPlan(plannedAsCollars([{ ...planned, lift: 0, drift: 0 }]), w, h, presets);
  assert.ok(straight && straight.scale > 0);
});
test("#5129 the turned-frame offer reads the planned holes too", () => {
  const src = read("src/modules/LayoutModule.jsx");
  assert.match(src, /turnedFrameFit\(holesToFit\(sel, tableCollars \|\| \[\], plannedHoles\)/);
  const cs = holesToFit({}, [], [planned]);
  const t = turnedFrameFit(cs, 600, 400, [500, 1000, 2000, 2500, 5000, 10000]);
  assert.ok(t === null || t.scale > 0);
});

// ---- GS-467 (#5130): the plan ranks an intercept over its sampled metres
const A = (hole, f, t, v, extra = {}) => ({ hole_id: hole, from: f, to: t, values: { Au: v }, ...extra });
const units = { Au: "ppm" }, elems = [{ symbol: "Au", unit: "ppm" }];
const biAssays = [A("H", 0, 1, 3), A("H", 3, 4, 3), A("H", 10, 11, 5), A("H", 11, 12, 5)]; // 0-4 m: 4 m @ 3, 2 m unsampled (6); 10-12 m: 2 m @ 5 (10)
test("#5130 bestInterceptGT / Rows: the fully sampled 2 m @ 5 (10) beats the 4 m @ 3 with 2 m unsampled (6, not 12)", () => {
  const comps = computeBestIntercepts(biAssays, "Au", "ppm", units, { cutoff: 1, maxInternalDilution: 2, minLength: 0 });
  assert.equal(bestInterceptGT(comps).get("H"), 10);
  const row = bestInterceptRows(comps).get("H");
  assert.deepEqual([row.from, row.to, row.length, row.grade], [10, 12, 2, 5]);
});
test("#5130 the drawing: colour value, label row and the mark at 10-12 m", () => {
  const collars = [{ hole_id: "H", x: 500, y: 500, z: 0, azimuth: 90, dip: -60, length: 20 }];
  const el = { id: "e2", type: "drillplan", w: 600, h: 400, scale: 500, centre: { x: 520, y: 500 }, colourBy: "bi:Au", labelWith: "bi", biCutoff: 1, biDilution: 2, labels: "all", gridM: 0 };
  const gi = drillPlanGradeInput(el, biAssays, elems);
  assert.equal(gi.perHole.get("H"), 10);
  const d = drillPlanDrawing(el, collars, biAssays, elems, null, null, null);
  const hole = d.holes[0], m = d.marks.find((x) => x.id === "H");
  assert.ok(m, "a mark on the trace");
  const at = (f) => [hole.ax + (hole.bx - hole.ax) * f, hole.ay + (hole.by - hole.ay) * f];
  const [p0, p1] = [at(10 / 20), at(12 / 20)];
  assert.ok(Math.abs(m.pts[0][0] - p0[0]) < 1e-6 && Math.abs(m.pts[1][0] - p1[0]) < 1e-6, "from 10 m to 12 m");
  assert.deepEqual(traceBetween(hole, 10, 12).map((p) => p.map((v) => +v.toFixed(6))), m.pts.map((p) => p.map((v) => +v.toFixed(6))));
  assert.ok(d.labels.placed.concat(d.labels.skipped ? [] : []).some((l) => /H 2\.00 m @ 5/.test(l.id)), `label: ${d.labels.placed.map((l) => l.id)}`);
});

// ---- GS-468 (#5131): cut-off, intercepts and assayed status from one eligible set
const base = Array.from({ length: 10 }, (_, i) => A("H", i, i + 1, 2));
const pxrf = Array.from({ length: 10 }, (_, i) => A("X", i, i + 1, 1000, { source: "pXRF" }));
test("#5131 pXRF readings neither lift the default cut-off nor make an unassayed hole an assayed miss", () => {
  const all = [...base, ...pxrf], el = { id: "e3", type: "drillplan", colourBy: "bi:Au" };
  assert.equal(drillPlanBiRule(el, base, "Au").cutoff, 2, "lab rows alone: P90 of 2");
  assert.equal(drillPlanBiRule(el, all, "Au").cutoff, 2, "pXRF rows do not move it");
  const gi = drillPlanGradeInput(el, all, elems);
  assert.equal(gi.perHole.get("H"), 20, "H keeps its intercept");
  assert.equal(gi.assayed.has("X"), false, "X was never assayed (lab): not an assayed hole");
  assert.equal(gi.assayed.has("H"), true);
  const colouring = drillPlanColouring(el, [{ id: "H" }, { id: "X" }], [{ hole_id: "H" }, { hole_id: "X" }], { ...gi, palette: [], ink: "#000" });
  assert.equal(colouring.styleOf("X").cross, true, "X is 'no Au assays' (the crossed ring), not 'assayed, below cut-off'");
});
test("#5131 rows excluded in QAQC > Totals and QC inserts count for nothing either", () => {
  const rows = [...base, ...Array.from({ length: 10 }, (_, i) => A("T", i, i + 1, 500, { excluded: "total" })), A("STD-1", 0, 1, 900, { sample_type: "standard" })];
  const el = { id: "e4", type: "drillplan", colourBy: "bi:Au" };
  assert.equal(drillPlanBiRule(el, rows, "Au").cutoff, 2);
  const gi = drillPlanGradeInput(el, rows, elems);
  assert.equal(gi.assayed.has("T"), false);
  assert.equal(gi.perHole.get("H"), 20);
});
test("#5131 a typed cut-off is untouched", () => {
  assert.equal(drillPlanBiRule({ biCutoff: 7 }, [...base, ...pxrf], "Au").cutoff, 7);
});

// ---- #5156: "highest grade" and "whole hole grade x length" read the same eligible rows
test("#5156 colour by max / gt: pXRF, QC inserts and rows excluded in Totals do not change a hole's value", () => {
  const rows = [...base, ...Array.from({ length: 10 }, (_, i) => A("H", i, i + 1, 1000, { source: "pXRF" })), ...pxrf, A("H", 3, 4, 900, { excluded: "total" }), A("STD-1", 0, 1, 900, { sample_type: "standard" })];
  const per = (kind) => { const gi = drillPlanGradeInput({ id: "e5", type: "drillplan", colourBy: `${kind}:Au` }, rows, elems); return holeGradeValues(gi.segs, kind); };
  assert.equal(per("max").get("H"), 2, "the lab 2 g/t, not the pXRF 1000");
  assert.equal(per("gt").get("H"), 20);
  assert.equal(per("max").has("X"), false, "a hole with only pXRF readings has no lab result");
  assert.equal(per("max").has("T") || per("gt").has("T"), false);
});
