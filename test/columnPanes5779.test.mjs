// TASKS.csv #5779 group 4 — the 3D Modelling panes in one column (Matt, 2026-12-26: "Build as drawn"): StepPane's column mode and the parts the panes share. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { implicitResult, structuralResult, unitCount } from "../src/lib/paneSteps.js";
import { gradeHistogram, logTicks } from "../src/lib/gradeHistogram.js";
import { polePath, typePicks } from "../src/lib/structurePicks.js";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-col5779-")), out = path.join(dir, "parts.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ stdin: { contents: 'export { default as StepPane } from "./src/components/StepPane.jsx"; export * from "./src/components/toolParts.jsx"; export * from "./src/modules/viewer/panes/paneParts.jsx"; export { default as TraceFitColumn } from "./src/modules/viewer/panes/TraceFitColumn.jsx"; export { default as GradeHistogram } from "./src/modules/viewer/panes/GradeHistogram.jsx"; export { default as UnsampledColumn } from "./src/modules/viewer/panes/UnsampledColumn.jsx"; export { default as VeinPane } from "./src/modules/viewer/panes/VeinPane.jsx"; export { default as PicksNet } from "./src/modules/viewer/panes/PicksNet.jsx";', resolveDir: path.join(here, ".."), loader: "jsx" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"] }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const P = await import(pathToFileURL(out).href), h = React.createElement, html = (...a) => renderToStaticMarkup(h(...a));

const pane = (extra) => html(P.StepPane, { id: "p", label: "Pane", column: true, steps: [{ key: "unit", label: "Unit", body: "CHOICES" }], action: { label: "Build it", onClick() {} }, fineTune: h("details", null, "FINE"), ...extra });

test("a column pane: the choices, Fine-tune, one gold Build, no step bar, no Back / Next; the result under it only when there is one", () => {
  const before = pane({ result: { key: null, body: null } });
  assert.doesNotMatch(before, /tablist|Back|Next|data-step-body="result"/);
  assert.equal(before.match(/gs-btn--primary/g).length, 1);
  assert.match(before, /data-step="unit"/);
  const after = pane({ result: { key: "r1", title: "Top of A", body: "FIGURES" } });
  assert.match(after, /data-step="result"/);
  const at = ["CHOICES", "FINE", "Build it", "Top of A", "FIGURES"].map((x) => after.indexOf(x));
  assert.deepEqual(at, [...at].sort((a, b) => a - b), "in the order drawn"); assert.ok(at[0] > 0);
});

test("a result whose surface was removed goes away with it (#5690)", () => assert.doesNotMatch(pane({ result: { key: null, title: "Top of A", body: false } }), /Top of A/));

test("Segmented: fill shares out the width and takes a tooltip; Figures: tight, a level's colour, a missing tile left out", () => {
  const s = html(P.Segmented, { label: "Shape", options: [["a", "Auto", "why"], ["b", "Tight"]], value: "a", onChange() {}, fill: true });
  assert.match(s, /flex:1 1 auto/); assert.match(s, /title="why"/);
  assert.doesNotMatch(html(P.Segmented, { label: "Shape", options: [["a", "Auto"]], value: "a", onChange() {} }), /flex:1 1 auto/, "elsewhere as before");
  const f = html(P.Figures, { tight: true, tiles: [["Worst", "9 m", null, "high"], false, ["n", "3"]] });
  assert.doesNotMatch(f, /240px/, "in a column the 240 px would be its height"); assert.match(html(P.Figures, { tiles: [["n", "3"]] }), /flex:0 1 240px/);
  assert.match(f, /padding:5px 7px/); assert.match(f, /--color-danger-fg/);
  assert.match(html(P.Figures, { tiles: [["n", "3"]] }), /padding:7px 10px/);
});

test("the figures of a surface run: typical and worst miss, surfaces, contacts left out only when some were", () => {
  const r = { n: 1, names: ["Top of A"], typicalMissM: 2.1, worstMissM: 9, left: 0, of: 40 };
  assert.doesNotMatch(html(P.RunFigures, { r }), /Contacts left out/);
  assert.match(html(P.RunFigures, { r: { ...r, left: 4 } }), /Contacts left out.*4 \/ 40/);
  assert.equal(P.runTitle(r), "Top of A"); assert.equal(P.runTitle({ names: ["Top of A", "Top of B", "Top of C"] }), "Top of A +2");
});

test("a unit's holes and intervals: its logged values only, in the holes the model takes", () => {
  const rows = [{ hole_id: "H1", value: "A" }, { hole_id: "H1", value: "A" }, { hole_id: "H2", value: "B" }, { hole_id: "H3", value: "A" }];
  assert.deepEqual(unitCount(rows, ["A"]), { holes: 2, intervals: 3 });
  assert.deepEqual(unitCount(rows, ["A", "B"], { H1: false }), { holes: 2, intervals: 2 });
  assert.deepEqual(unitCount(rows), { holes: 3, intervals: 4 });
  assert.deepEqual(unitCount(undefined, ["A"]), { holes: 0, intervals: 0 });
});

// Structures
const tight = [[60, 110], [62, 112], [58, 108], [61, 111], [59, 109]].map(([dip, azimuth], i) => ({ hole_id: `H${i}`, value: "FZ", dip, azimuth }));
const fan = Array.from({ length: 60 }, (_, i) => ({ hole_id: "R", value: "SHR", dip: 90 - (Math.asin(((i + 0.5) / 60)) * 180) / Math.PI, azimuth: (i * 137.508) % 360 })); // poles spread evenly over the hemisphere
test("one type's picks: the oriented ones only, in the holes the model takes, with the Stereonet's own mean and k", () => {
  const rows = [...tight, { hole_id: "H9", value: "FZ", dip: null, azimuth: 10 }, { hole_id: "H9", value: "FZ", dip: "", azimuth: "" }, { hole_id: "H9", value: "BED", dip: 10, azimuth: 10 }];
  const r = typePicks(rows, "FZ");
  assert.deepEqual([r.n, r.picks.length], [7, 5]);
  assert.ok(Math.abs(r.stats.meanDip - 60) < 0.5 && Math.abs(r.stats.meanDipDir - 110) < 0.5 && r.stats.k > 500 && !r.stats.noPreferred);
  assert.deepEqual([typePicks(rows, "FZ", { H0: false, H9: false }).n, typePicks(rows, "FZ", { H0: false, H9: false }).picks.length], [4, 4]);
  assert.equal(typePicks(rows, "none").stats, null);
});
test("the poles are one path, the ones that fall together drawn once, and none leaves the net", () => {
  const p = polePath([...fan, ...fan], 66, 62), pts = [...p.matchAll(/M([\d.]+) ([\d.]+)h0/g)];
  assert.ok(pts.length > 50 && pts.length <= 60);
  for (const [, x, y] of pts) assert.ok(Math.hypot(x - 66, y - 66) <= 62.8);
  const [, x, y] = polePath([{ dip: 60, azimuth: 90 }], 66, 62).match(/M([\d.]+) ([\d.]+)h0/); // a plane dipping east has its pole to the west
  assert.ok(Number(x) < 66 && Number(y) === 66);
});
test("beside the net: k of n, the mean plane, k; no mean plane when the picks have no preferred orientation", () => {
  const a = html(P.PicksNet, { rows: tight, type: "FZ", shown: null });
  assert.match(a, /5 \/ 5/); assert.match(a, /60° → 110°/); assert.doesNotMatch(a, /no preferred orientation/);
  const b = html(P.PicksNet, { rows: fan, type: "SHR", shown: null, note: { note: "in the model area" } });
  assert.match(b, /none/); assert.match(b, /no preferred orientation/); assert.match(b, /in the model area/); assert.doesNotMatch(b, / → /);
});
test("Implicit surface and Structures each show their own newest run, whichever was built last", () => {
  const mk = (runId, name, tool = "implicit surface (GemPy)") => ({ name, params: { runId, tool, contactFit: { points: 9, typicalMissM: 1, worstMissM: 2 } } });
  const list = [mk("i", "Top of A"), mk("s", "Structure: FZ"), mk("f", "Fault: F1"), mk("k", "Top of B", "stratigraphic stack (GemPy)"), mk("k", "Top of C", "stratigraphic stack (GemPy)")];
  assert.deepEqual([implicitResult(list).runId, structuralResult(list).runId], ["i", "s"]);
  assert.deepEqual([implicitResult([list[1]]), structuralResult([list[0]])], [null, null]);
});

// Veins / dykes
const VEIN = { tool: "vein/dyke (midplane + thickness field)", target: "V1", generatedAt: "t", intercepts: 12, trueThicknessMeanM: 1.5, trueThicknessMinM: 0.4, trueThicknessMaxM: 3.1, dip: 61.2, dipDir: 133, shape: "planar", attitudeSource: "fitted", contactResidualRmsM: 0.21 };
const vein = (o = {}) => html(P.VeinPane, { toolPane: "vein", paneHeader: () => null, vein_units: ["V1"], veinTarget: "V1", veinDip: "", veinDipDir: "", veinCellSize: 0, veinSearchRadius: 0, implicitSurfaces: [], props: {}, ...o });
test("Veins: untouched boxes read fit and auto and stay empty; a typed value shows, and Fine-tune says what changed", () => {
  const s = vein();
  assert.equal((s.match(/value="" placeholder="fit"|placeholder="fit"[^>]*value=""/g) || []).length, 2);
  assert.equal((s.match(/value="" placeholder="auto"|placeholder="auto"[^>]*value=""/g) || []).length, 2);
  assert.match(s, /<span>Fine-tune<\/span><small><\/small>/); assert.doesNotMatch(s, /Or a line/, "no lines in the project");
  const t = vein({ veinSearchRadius: 80 });
  assert.match(t, /value="80"/); assert.match(t, /<span>Fine-tune<\/span><small>1 changed: Search<\/small>/);
});
test("Veins: the figures of the newest vein, the warning first when its walls miss it", () => {
  const s = vein({ implicitSurfaces: [{ name: "Vein: V1", params: VEIN }] });
  for (const k of ["Vein: V1", "1.50 m", "0.40 m", "3.10 m", "61° → 133°", "12", "0.21 m", "Planar"]) assert.ok(s.includes(k), k);
  assert.doesNotMatch(s, /data-vein-miss/);
  const m = vein({ implicitSurfaces: [{ name: "Vein: V1", params: { ...VEIN, contactResidualRmsM: 6.6 } }] });
  assert.ok(m.indexOf("data-vein-miss") > 0 && m.indexOf("data-vein-miss") < m.indexOf("True thickness"));
});
test("Veins: a line's fit in the column: chips, Heights only with its own altitudes, the dip button beside its warning", () => {
  const fit = { dip: 55, dipDir: 120, points: 38, source: "terrain", dropped: 0, plane: { ok: true, rms: 4, dipErrorDeg: 3, problems: [] } }, line = (o) => html(P.TraceFitColumn, { id: "l", name: "L", fit, sel: { order: 1 }, setSel() {}, onRemove() {}, ...o });
  const a = line({});
  assert.match(a, /55° → 120° ± 3°/); assert.doesNotMatch(a, /Heights|Use the map/); assert.match(a, /no thickness/); assert.match(a, /Remove line/);
  assert.match(line({ hasZ: true }), /Heights/);
  assert.match(line({ fit: { ...fit, plane: { ...fit.plane, problems: ["straight"] } } }), /Near-straight.*Use the map or default dip/);
  assert.match(line({ fit: { ...fit, usedMapDip: true, mapSource: "default" }, sel: { order: 1, mapDip: true } }), /not measured.*Use the fitted dip/);
  assert.match(line({ sel: { order: 2 } }), /Too few points for an order 2 surface/);
});

test("the samples' histogram: log bins of the values above 0, below detection counted apart, ticks at powers of ten", () => {
  const rows = [0.01, 0.1, 0.1, 1, 10, 100].map((v) => ({ values: { Au: v } })).concat([{ values: { Au: 0.005 }, qualifiers: { Au: "<" } }, { values: { Au: 0.005 }, bdl: ["Au"] }, { values: { Au: 0 } }, { values: { Au: null } }, { values: { Cu: 5 } }]);
  const hist = gradeHistogram(rows, "Au", 4);
  assert.deepEqual([hist.lo, hist.hi, hist.below, hist.n], [-2, 2, 2, 6]);
  assert.deepEqual(hist.bins, [1, 2, 1, 2]); // 100, the largest, falls in the last bin
  assert.deepEqual(logTicks(hist.lo, hist.hi), [0.01, 0.1, 1, 10, 100]);
  assert.deepEqual(logTicks(0.31, 0.6), [2, 4], "a narrow range: its two ends");
  assert.equal(gradeHistogram([{ values: { Au: 0 } }], "Au"), null);
  const one = gradeHistogram([{ values: { Au: 2 } }], "Au"); assert.ok(one.hi > one.lo && one.bins.reduce((a, b) => a + b) === 1);
});

test("Grade shell: the histogram is gold from the cut-off up, with its line, and follows the value being typed", () => {
  const hist = gradeHistogram([0.01, 0.1, 1, 10].map((v) => ({ values: { Au: v } })), "Au", 4), at = (typed) => html(P.GradeHistogram, { hist, cutoff: 0.5, draft: { subscribe: () => () => {}, get: () => typed } });
  assert.equal(at(null).match(/data-above/g).length, 1 + 1); assert.equal(at(0.05).match(/data-above/g).length, 3);
  assert.match(at(null), /stroke="#6b430b"/); assert.doesNotMatch(at(null), /role="slider"/, "nothing to drag without onCut"); assert.doesNotMatch(at(null), /stroke-dasharray/, "no hollow bar with nothing below detection");
});

test("after a run the choices fold to one line and stay mounted; with no result they are open and the line is not shown", () => {
  const before = pane({ fold: "CHOICES LINE", result: { key: null, body: null } }), after = pane({ fold: "CHOICES LINE", result: { key: "r", title: "Shell", body: "FIGURES" } });
  assert.match(before, /<details data-choices-fold="" open="">/); assert.match(before, /<summary class="tl-card tl-fold" style="display:none/);
  assert.match(after, /<details data-choices-fold="">/); assert.doesNotMatch(after, /display:none/);
  assert.ok(after.includes("Build it") && after.indexOf("CHOICES LINE") < after.indexOf("FIGURES"));
});

test("Grade shell: unsampled metres in the column: value beside the choice, the log and its factor only when a log is chosen", () => {
  const u = { info: { holes: 3, sampledM: 90, drilledM: 100, share: 0.9 }, set() {}, symbol: "Au", unit: "ppm", logChoices: [{ key: "l", label: "U log", unit: "ppm" }], unassayed: ["A"] };
  const barren = html(P.UnsampledColumn, { u: { ...u, mode: "barren", value: "0.005", byDefault: true, lowest: 0.01 } });
  assert.match(barren, /½ lowest/); assert.match(barren, /90 \/ 100 m/); assert.match(barren, /never assayed/); assert.doesNotMatch(barren, /pick a log/);
  const log = html(P.UnsampledColumn, { u: { ...u, mode: "log", value: "", logKey: "l", logSource: { label: "U log" } } });
  assert.match(log, /pick a log/); assert.match(log, /reading ×/); assert.doesNotMatch(log, /never assayed/);
  assert.equal(html(P.UnsampledColumn, { u: { ...u, info: { holes: 0 } } }), "");
});
