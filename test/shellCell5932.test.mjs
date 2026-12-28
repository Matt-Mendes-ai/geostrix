// TASKS.csv #5932 (usability review of v0.2.47) — the Grade shell's Cell box said 50 m while the build ran at 20: 50 was both the opening value and the sign that nobody had typed one.
// Now nothing typed is "" and the box shows the cell the build runs at. Checked through the run's own code (modellingRuns.js) and the pane's (useShellCell.js) on synthetic holes:
// the size shown before the build is the one in the built shell's record, whatever sets it, and a typed 50 m is 50 m. Made-up hole ids.
import { mkTemp } from "./helpers/mkTemp.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { trendBasis, trendScales } from "../src/lib/trend.js";
import { chooseShellCell } from "../src/lib/viewer/shellCell.js";
import { previewFieldOpts } from "../src/lib/viewer/shellCutPreview.js";

const kept = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-cell5932-")), out = path.join(dir, "cell.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: `export { createModellingRuns } from "./src/modules/viewer/modellingRuns.js"; export { plannedShellCell } from "./src/modules/viewer/useShellCell.js";`, resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns, plannedShellCell } = await import(pathToFileURL(out).href);

// n x n vertical holes `gap` m apart, 120 m deep, 2 m samples: Cu 2 % from 40 m down over `thick` m in the inner holes, 0.05 % elsewhere; gaps: every third hole sampled only from 30 to 90 m
function holes(gap, thick = 40, n = 4, { gaps = false } = {}) {
  const collars = [], survey = [], assays = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const id = `T-${i}-${j}`, inner = i > 0 && i < n - 1 && j > 0 && j < n - 1;
    collars.push({ hole_id: id, x: 1000 + i * gap, y: 2000 + j * gap, z: 500, azimuth: 0, dip: 90, length: 120 }); survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
    for (let d = 0; d < 120; d += 2) if (!(gaps && (i + j) % 3 === 0 && (d < 30 || d >= 90))) assays.push({ hole_id: id, from: d, to: d + 2, values: { Cu: inner && d >= 40 && d < 40 + thick ? 2 : 0.05 } });
  }
  return { collars, survey, assays };
}
const settings = { modelArea: "all", visibleHoles: {}, layers: { litho: [] }, customLayers: [], domains: [], numericSymbol: "Cu", numericCutoff: 1, numericCellSize: "", numericSearchRadius: 100, numericFlatReach: "", numericCellHeight: "", numericMethod: "idw2", numericCloseShell: false,
  numericMinHoles: 1, numericIncludeQAQC: false, numericPadding: 25, numericUseComposites: true, numericCompositeLength: 2, numericMinCoverage: 0.5, numericMaxBlocks: 1000000, desurveyMethod: "minimumCurvature", assayElements: [{ symbol: "Cu", unit: "%" }] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function build(over) {
  const got = { notices: [], surfaces: [], hint: null }, p = { ...settings, ...over }, t = p.trend;
  const base = { ...p, tracesRef: { current: [] }, setNotices: (f) => { got.notices = typeof f === "function" ? f(got.notices) : f; }, setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; }, setNumericBudgetHint: (h) => { got.hint = h; },
    implicitGroupRef: { current: { add() {}, remove() {}, children: [] } }, implicitMeshesRef: { current: [] }, apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (q) => ({ x: q.x, y: -q.z, z: q.y }), originRef: { current: { x: 0, y: 0, z: 0 } }, isSameProject: () => true, getProjectToken: () => 1,
    trendWarp: () => (t ? { enabled: true, trend: t, basis: trendBasis(t), scales: trendScales(t), params: { trend: t.name, dip: t.dip, dipAzimuth: t.dipAzimuth, pitch: t.pitch, ratios: t.ratios } } : { enabled: false }) };
  const ctx = new Proxy(base, { get: (o, k) => (k in o ? o[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  kept["geostrix.shellMode"] = p.mode || "tight";
  createModellingRuns(ctx, { current: {} }).runNumericModel({});
  for (let i = 0; i < 600 && !got.surfaces.length && !got.notices.some((q) => /failed/i.test(String(q.text || q))) && !got.hint?.needed; i++) await wait(50);
  await wait(50);
  return { params: got.surfaces[0]?.params, hint: got.hint, said: got.notices.map((q) => String(q.text || q)) };
}
const plan = (over) => { const p = { ...settings, ...over }; return plannedShellCell({ samplesKey: "k", symbol: p.numericSymbol, cutoff: p.numericCutoff, elementUnits: { Cu: "%" }, assays: p.assays, collars: p.collars, survey: p.survey, layers: p.layers, customLayers: p.customLayers, visibleHoles: p.visibleHoles, modelArea: p.modelArea,
  desurveyMethod: p.desurveyMethod, includeQAQC: false, useComposites: p.numericUseComposites, compositeLength: p.numericCompositeLength, minCoverage: p.numericMinCoverage, capValue: NaN, height: p.numericCellHeight, flatReach: p.numericFlatReach, searchRadius: p.numericSearchRadius, padding: p.numericPadding, trend: p.trend || null, shellMode: p.mode || "tight",
  budget: Math.max(200000, p.numericMaxBlocks) }); };
const recordCell = (p) => [p.cellSizeM, p.cellM?.[2] ?? p.cellSizeM];
const planCell = (c) => [c.cell, c.height ?? c.cell];

const dipping = { name: "T", dip: 30, dipAzimuth: 90, pitch: 0, ratios: { major: 3, semiMajor: 2, minor: 1 } };
const log = { collars: holes(24).collars, survey: holes(24).survey, assays: [], layers: { litho: [], magsusc: holes(24).assays.map((a) => ({ hole_id: a.hole_id, from: a.from, to: a.to, value: a.values.Cu })) }, numericSymbol: "log:magsusc" };
const CASES = {
  "the hole spacing": [holes(24), "spacing", 20], "holes far apart, a thick body": [holes(80, 80), "thin", 40], "a thin body": [holes(30, 4), "thin", 3],
  "the block budget": [{ ...holes(24, 40, 10), numericMaxBlocks: 200000, numericPadding: 1500, numericSearchRadius: 200 }, "budget", 55],
  "a cell height typed": [{ ...holes(24), numericCellHeight: 5 }, "spacing", 20], "a flat search": [{ ...holes(24), numericFlatReach: 20 }, "spacing", 20], "a structural trend": [{ ...holes(24), trend: dipping }, "spacing", 20],
  Smooth: [{ ...holes(24), mode: "envelope" }, "spacing", 20], "raw samples": [{ ...holes(24), numericUseComposites: false }, "spacing", 20], "core left unsampled": [holes(24, 40, 4, { gaps: true }), "spacing", 20],
  "the checked holes only": [{ ...holes(24), modelArea: "checked", visibleHoles: Object.fromEntries(holes(24).collars.map((c) => [c.hole_id, c.x !== 1024])) }, null, null], "a downhole log": [log, "spacing", 20],
};
for (const [name, [data, by, cell]] of Object.entries(CASES)) test(`#5932 the size shown is the size that runs: ${name}`, async () => {
  const shown = await plan(data), ran = await build(data);
  assert.ok(ran.params, ran.said.join(" | "));
  assert.deepEqual(planCell(shown), recordCell(ran.params));
  if (by) { assert.equal(shown.by, by); assert.equal(shown.cell, cell); }
});

test("#5932 a typed 50 m runs at 50 m and is recorded so, where the untouched box runs at 20", async () => {
  assert.equal((await build({ ...holes(24), numericCellSize: 50 })).params.cellSizeM, 50);
  assert.equal((await build({ ...holes(24), numericCellSize: 35 })).params.cellSizeM, 35);
});
test("#5932 over the budget, a typed 50 m stops as any typed size does; the untouched cell grows, and the larger budget offered is the one counted at its own size", async () => {
  const big = CASES["the block budget"][0], typed = await build({ ...big, numericCellSize: 50 });
  assert.equal(typed.params, undefined); assert.equal(typed.hint.cell, 50); assert.ok(typed.hint.fit > 50);
  const auto = await build(big);
  assert.equal(auto.params.cellSizeM, 55); assert.deepEqual(auto.hint, { advice: true, budget: 5000000, cell: 20 }); // said 50 with the blocks of 20
  const p = await plan(big); assert.equal(p.wanted, 20); assert.ok(p.needed > 200000);
});
test("#5932 nothing to show: no sample at the cut-off; the live preview reads an untouched cell as the run does, and a typed 50 as 50", async () => {
  assert.equal(await plan({ ...holes(24), numericCutoff: 9 }), null);
  const pts = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 100, z: 50 }];
  assert.deepEqual([previewFieldOpts(pts, { cellSize: null, spacingM: 24 }), previewFieldOpts(pts, { cellSize: 50, spacingM: 24 }), previewFieldOpts(pts, { cellSize: "" })].map((o) => o.cellSize.dx), [20, 50, 50]);
  const wide = Array.from({ length: 60 }, (_, k) => ({ hole_id: "a", x: 0, y: 0, z: -2 * k, value: 2, from: 2 * k, to: 2 * k + 2 })), c = chooseShellCell({ points: wide, cutoff: 1, searchM: 100, padM: 25 });
  assert.deepEqual([c.cs, c.by, c.spacingM], [50, null, undefined]); // one hole, 120 m of grade: no spacing, a thick body, the standard cell
});
test("#5932 the block budget: one rule for the box and the run, for the pane's Set as for the run's list", async () => {
  const { shellBudgetIn, shellBudgetsFor } = await import("../src/lib/estimationMeta.js"), list = shellBudgetsFor(() => false); // no room above 5 million
  for (const allowed of [list, new Set(list)]) assert.deepEqual([undefined, "", 1, 1000000, 50000000].map((b) => shellBudgetIn(allowed, b)), [200000, 200000, 200000, 1000000, 5000000]);
  assert.match(fs.readFileSync(path.join(root, "src/modules/viewer/panes/GradeShellPane.jsx"), "utf8"), /budget: shellBudgetIn\(shellBudgetOk, numericMaxBlocks\)/);
  assert.match(fs.readFileSync(path.join(root, "src/modules/viewer/modellingRuns.js"), "utf8"), /blockBudget = shellBudgetIn\(shellBudgets, numericMaxBlocks\)/);
});
test("#5932 wiring: one rule for the box and the run; nobody tells an untouched cell by its 50", () => {
  const src = (f) => fs.readFileSync(path.join(root, "src", f), "utf8"), pane = src("modules/viewer/panes/GradeShellPane.jsx"), runs = src("modules/viewer/modellingRuns.js");
  assert.match(runs, /shellCell\.js"\)\)\.chooseShellCell\(\{/); assert.match(src("modules/viewer/useShellCell.js"), /chooseShellCell\(\{ points,/);
  for (const f of ["modules/viewer/modellingRuns.js", "modules/viewer/panes/GradeShellPane.jsx", "lib/viewer/shellCutPreview.js", "modules/ViewerModule.jsx"]) assert.doesNotMatch(src(f), /(?:numericCellSize|asked) === NUMERIC_CELL_DEFAULT/, f);
  assert.match(pane, /note=\{cellAuto \? tr\("suggested"\) : null\}/); assert.match(pane, /allowEmpty=\{!cellAuto [^}]*\} suggested=\{cellAuto\} value=\{cellRuns\}/);
  assert.match(pane, /\$\{cellText\} m`\)\}<\/span><\/>\}/); // the folded line
  assert.match(pane, /otherCell && !lastShell\.name\.endsWith\(" m cells"\)/); // not "..., 50 m cells · 50 m"
  assert.match(src("modules/viewer/guided/guidedTools.js"), /ownCell\(gs\.values\.cellSize\)/);
});
