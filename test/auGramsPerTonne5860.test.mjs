// TASKS.csv #5860 — Probable grade said "Cut-off (ppm)" for gold where the rest of the app says g/t. It is the same number under another name:
// the unit the calculation gets and the one kept with a prediction stay as they were. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), tools = root;
const req = createRequire(path.join(tools, "package.json")), React = req("react"), TR = req("react-test-renderer"), { build } = req("esbuild");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};

const cache = path.join(tools, "node_modules", ".cache"); fs.mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-au5860-"));
const STORE = `export const useStore = () => globalThis.__au5860;`;
const client = /[\\/]drillPlannerClient\.js$/;
const plug = { name: "au", setup(b) {
  b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (x) => ({ path: x.kind === "require-call" ? x.path : pathToFileURL(req.resolve(x.path)).href, external: true }));
  b.onResolve({ filter: /\?(url|raw)$/ }, (x) => ({ path: x.path, namespace: "none" })); b.onLoad({ filter: /./, namespace: "none" }, () => ({ contents: 'export default "";' }));
  b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ contents: STORE }));
  // a made-up deposit can fit weakly: the question is answered yes, as a person would
  b.onLoad({ filter: /[\\/]lib[\\/]confirmDialog\.js$/ }, (x) => { const t = fs.readFileSync(x.path, "utf8"), y = t.replace(/export (async function|function|const) askConfirm\b/, "$1 plainAsk"); assert.notEqual(t, y); return { resolveDir: path.dirname(x.path), contents: y + "\nexport const askConfirm = async () => true;" }; });
  b.onLoad({ filter: /[\\/]components[\\/]Ribbon\.jsx$/ }, () => ({ loader: "js", contents: "export const TaskPaneHeader = () => null;" })); // #5779: a page of its own; its header listens to the page
  b.onLoad({ filter: client }, (a) => { const t = fs.readFileSync(a.path, "utf8"); assert.ok(t.includes("export function runPlanner(")); return { resolveDir: path.dirname(a.path), contents: t.replace("export function runPlanner(", "function plain(") + "\nexport const runPlanner = (j, o) => { globalThis.__jobs5860.push(j); return plain(j, o); };" }; });
} };
const out = path.join(dir, "panel.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: 'export { default as Panel } from "./src/components/ProbableGradePanel.jsx"; export { PlannedHoleRow } from "./src/components/PlannedHoleParts.jsx";', resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  nodePaths: [path.join(tools, "node_modules")], loader: { ".js": "jsx", ".css": "empty", ".svg": "text", ".png": "dataurl" }, logLevel: "error", plugins: [plug], banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(path.join(tools, "package.json"))});` } })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);

// 20 holes across a dipping zone; every element carries the same numbers, so only the names of the units can differ
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(5860), collars = [], survey = [], grades = [];
for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
  const hole_id = `SYN-${i}${j}`; collars.push({ hole_id, x: i * 50, y: j * 60, z: 400, length: 120 }); survey.push({ hole_id, depth: 0, azimuth: 90, dip: -65 });
  for (let d = 0; d < 120; d += 2) grades.push({ hole_id, from: d, to: d + 2, g: +(0.02 + Math.exp(-(((d + 1 - 35 - i * 8) / 12) ** 2)) * (1 + 2 * rnd())).toFixed(3) });
}
const planned = [0, 1].map((k) => ({ id: `p${k}`, name: `PLAN-${k + 1}`, x: 30 + k * 55, y: 30 + k * 60, z: 400, azimuth: 90, dip: -60, length: 110, status: "proposed" }));
const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join("")), text = (r) => words(r.root).replace(/\s+/g, " ");
const open = async (symbol, unit, { voxelModels = [], props } = {}) => {
  globalThis.__jobs5860 = []; const saved = {};
  globalThis.__au5860 = { project: { epsg: 26908, crsSet: true, drillPrograms: [] }, collars, survey, plannedHoles: planned, voxelModels, layers: {}, assayElements: [{ symbol, unit }], assays: grades.map(({ g, ...a }) => ({ ...a, [symbol]: g, values: { [symbol]: g } })),
    getProjectToken: () => ({ key: `${symbol}|${unit}` }), isSameProject: () => true, undoCheckpoint() {}, setDrillPrograms() {}, addPlannedHole() {}, updatePlannedHole: (id, p) => { saved[id] = { ...saved[id], ...p }; }, updatePlannedHoles: (l) => l.forEach(([id, p]) => { saved[id] = { ...saved[id], ...p }; }) };
  const el = (plannedHoles) => React.createElement(L.Panel, { plannedHoles, collars, survey, voxelModels, desurveyMethod: "minimum_curvature", surfaces: [], ...props });
  let r; await TR.act(async () => { r = TR.create(el(planned)); });
  return { r, saved, stored: () => TR.act(async () => r.update(el(planned.map((h) => ({ ...h, ...saved[h.id] }))))) /* the holes as the project now holds them */, close: () => TR.act(async () => r.unmount()) };
};
const predict = async (w) => {
  await TR.act(async () => { w.r.root.findAll((n) => n.type === "button" && /^Predict 2 /.test(words(n)))[0].props.onClick({}); });
  for (let i = 0; i < 400 && Object.keys(w.saved).length < 2; i++) await TR.act(async () => { await new Promise((q) => setTimeout(q, 25)); });
  await w.stored(); // #5779: the chances are the holes' own; what the run used and said is behind the Details square
  await TR.act(async () => { w.r.root.findAll((n) => n.type === "button" && words(n) === "Details")[0].props.onClick({}); });
  assert.match(text(w.r), /Predicted 2 holes/);
};
const line = async (prediction) => { let r; await TR.act(async () => { r = TR.create(React.createElement(L.PlannedHoleRow, { hole: { ...planned[0], prediction }, collars, survey, onUpdate() {}, onRemove() {} })); }); const t = text(r); await TR.act(async () => r.unmount()); return /At [\d.,]+ .*?(?:intercept|m at [^:]*?)\./.exec(t)?.[0] ?? t; };
const plainPrediction = (saved) => JSON.stringify(Object.values(saved).map(({ prediction: { date, stamp, element, unit, ...rest } }) => rest), (k, v) => (["date", "element", "unit", "name", "source"].includes(k) ? undefined : v));

for (const [symbol, unit, shown] of [["Au", "ppm", "g/t"], ["AuEq", "ppm", "g/t"], ["Ag", "ppm", "g/t"], ["Au", "ppb", "ppb"], ["Au", "g/t", "g/t"], ["Cu", "ppm", "ppm"], ["Cu", "%", "%"]]) {
  test(`the cut-off's label: ${symbol} in ${unit} reads ${shown}`, async () => { const w = await open(symbol, unit); assert.ok(text(w.r).includes(`Cut-off${shown}Min.`), text(w.r).match(/Cut-off.{0,12}/)?.[0]); /* #5779: the unit stands inside the box */ await w.close(); });
}

test("a cap from Grade estimation is said in the same unit", async () => {
  const w = await open("Au", "ppm", { voxelModels: [{ id: "v1", name: "Au estimate", property: "Au", cells: [], source: "estimate-ok", params: { element: "Au", unit: "ppm", capValue: 2.5, compositeLengthM: 2 } }] });
  const t = text(w.r) + w.r.root.findAll((n) => n.type === "label").map((n) => n.props.title || "").join(" ") /* #5779: the model's tooltip, and Details after a run */; if (!/Capped at/.test(t)) assert.fail("the made-up estimate is not offered as a grade model: " + t.slice(0, 300));
  assert.match(t, /Capped at 2\.5 g\/t/); await w.close();
});

test("after a run gold reads g/t in the panel and under each hole; what is calculated and kept is the same, to the last digit", async () => {
  const au = await open("Au", "ppm"); await predict(au); const auText = text(au.r), auJobs = globalThis.__jobs5860; await au.close();
  const cu = await open("Cu", "ppm"); await predict(cu); const cuText = text(cu.r), cuJobs = globalThis.__jobs5860; await cu.close();
  // nothing calculated or kept moves: the prediction keeps "ppm", and the two elements, with the same numbers, give the same jobs and the same answers
  for (const h of Object.values(au.saved)) assert.equal(h.prediction.unit, "ppm");
  const jobs = (l) => JSON.stringify(l.map(({ kind, points, rules, opts, holes }) => ({ kind, points, rules, opts, holes })));
  assert.equal(jobs(auJobs), jobs(cuJobs)); assert.equal(plainPrediction(au.saved), plainPrediction(cu.saved)); assert.ok(plainPrediction(au.saved).length > 200);
  // what is read: the same number, the other name
  const cut = (t) => /at a cut-off of ([\d.,]+) (\S+?)\./.exec(t).slice(1);
  assert.deepEqual(cut(cuText)[1], "ppm"); assert.deepEqual(cut(auText), [cut(cuText)[0], "g/t"]);
  const a = await line(au.saved.p0.prediction), c = await line(cu.saved.p0.prediction);
  assert.match(c, /Cu ≥ [\d.]+ ppm/); assert.equal(a, c.replaceAll(" ppm", " g/t").replace("Cu ≥", "Au ≥")); /* #5946: figures and a bar */ assert.ok(!a.includes("ppm"), a);
});

// ---- the drill program's CSV ----
import Papa from "papaparse";
import { programCsvText } from "../src/lib/drillPlanner/programExport.js";
import { plannedHolesFromRows } from "../src/lib/plannedImport.js";
const pred = { pHit: 0.6123, gt: [1.2, 12.34, 40.5], gtMean: 15.678, hitLength: [2, 6, 12], hitGrade: [1, 2.05, 4] };
const csv = (element, unit) => programCsvText({ rows: [{ h: { order: 1, x: 500000, y: 6000000, z: 1000, azimuth: 90, dip: -60, length: 150, cost: 150, cumCost: 150, cumMetres: 150, score: 0.0123, pad: "a" }, pred }], names: ["P1"], above: 1, money: false, cur: "$",
  unit, type: "DD", why: () => "Between holes.", padName: () => "Pad 1", rule: "balanced", ruleName: "Balanced", kappa: 0.5, source: { element }, model: { n: 100, holes: 10, vg: { model: "spherical", range: 80, nugget: 0.2 }, fit: { rSquared: 0.9 } },
  rules: { cutoff: 1, minLength: 2, maxInternalDilution: 3 }, step: 2, target: null, version: "0.0.0", epsg: 26909 }).replace(/generated \S+/, "generated T");

test("the drill program's CSV: gold and silver in ppm are named g/t in the columns and the notes, any other unit as it is", () => {
  for (const [symbol, unit, shown] of [["Au", "ppm", "g/t"], ["Ag", "ppm", "g/t"], ["AuEq", "ppm", "g/t"], ["Au", "g/t", "g/t"], ["Au", "ppb", "ppb"], ["Cu", "ppm", "ppm"], ["Cu", "%", "%"]]) {
    const t = csv(symbol, unit), head = t.split(/\r?\n/).find((l) => !l.startsWith("#")).split(",");
    for (const c of ["grade_x_m_p10_", "grade_x_m_p50_", "grade_x_m_p90_", "grade_x_m_expected_", "typical_hit_grade_"]) assert.ok(head.includes(c + shown), `${symbol} ${unit}: ${head}`);
    assert.ok(t.includes(`# Grade model: ${symbol} (${shown}),`) && t.includes(`cut-off 1 ${shown},`), t.slice(0, 900));
    if (shown === "g/t") assert.ok(!t.includes("ppm"));
  }
  assert.equal(csv("Au", "ppm"), csv("Cu", "ppm").replaceAll("ppm", "g/t").replace("Cu (", "Au (")); // the same numbers, to the last digit
});

test("the planned holes' own CSV import reads the file's holes the same under either name", () => {
  const read = (t) => { const p = Papa.parse(t, { header: true, comments: "#", skipEmptyLines: true }); return plannedHolesFromRows(p.data, p.meta.fields); };
  const g = read(csv("Au", "ppm")), c = read(csv("Cu", "ppm"));
  assert.deepEqual(g.holes, c.holes); assert.deepEqual(g.missing, []);
  assert.deepEqual([g.holes[0].x, g.holes[0].y, g.holes[0].z, g.holes[0].azimuth, g.holes[0].dip, g.holes[0].length], [500000, 6000000, 1000, 90, -60, 150]);
});
