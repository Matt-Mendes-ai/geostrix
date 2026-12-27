// TASKS.csv #5826 — Best intercepts' true width structure (dip direction, dip) and the cut-off lasted only until the app closed. They are kept with the
// project now, only when the user set them; a reopened project starts from them, shown in the panel. SYNTHETIC data only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { savedCutoffs, savedRule, withIntercepts } from "../src/lib/interceptSaved.js";
import { reportIntercepts } from "../src/lib/sectionReport.js";
import { fieldsFromPayload, payloadFromFields, emptyFields, extraDirtyValues } from "../src/lib/projectFields.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const set = () => withIntercepts(withIntercepts({ name: "p", epsg: 28350 }, { sym: "Au", unit: "ppm", cutoff: 0.7 }), { trueWidth: { on: true, dipDir: "90", dip: "60" } });

// ---- the panel
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-bi5826-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store;", loader: "js" }));
} };
const out = path.join(dir, "bi.mjs");
fs.writeFileSync(out, (await build({ entryPoints: [path.join(root, "src", "components", "BestIntercepts.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore],
  external: ["react", "react-dom", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error",
  define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' } })).outputFiles[0].text);
const node = () => ({ addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, contains: () => false, style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } });
globalThis.document = { ...node(), activeElement: null, body: node(), documentElement: node(), createElement: node };
globalThis.window = { ...node(), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
const { default: BestIntercepts } = await import(pathToFileURL(out).href);
const React = (await import("react")).default, TestRenderer = (await import("react-test-renderer")).default;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("#5826 only what was set is kept; the same value again changes nothing", () => {
  const p = set();
  assert.deepEqual(p.intercepts, { cutoffs: { Au: { v: 0.7, unit: "ppm" } }, trueWidth: { on: true, dipDir: "90", dip: "60" } });
  assert.equal(withIntercepts(p, { sym: "Au", unit: "ppm", cutoff: 0.7 }), p);
  assert.equal(withIntercepts(p, { trueWidth: { on: true, dipDir: "90", dip: "60" } }), p);
  assert.equal(withIntercepts(p, { sym: "Au", unit: "ppm", cutoff: NaN }), p);
});

test("#5826 a cut-off typed in another unit is not read", () => {
  assert.deepEqual(savedCutoffs(set(), { Au: "ppm" }), { Au: 0.7 });
  assert.deepEqual(savedCutoffs(set(), { Au: "ppb" }), {});
  assert.deepEqual(savedCutoffs({}, { Au: "ppm" }), {});
  assert.equal(savedRule({}, [{ symbol: "Au", unit: "ppm" }]), undefined);
});

test("#5826 the file: a project without settings is written as before; with them they come back, and the change marks the project unsaved", () => {
  const live = emptyFields();
  assert.equal(payloadFromFields(live).project.intercepts, undefined);
  const file = JSON.parse(JSON.stringify(payloadFromFields({ ...live, project: set() })));
  assert.deepEqual(fieldsFromPayload(file, "p").project.intercepts, set().intercepts);
  assert.notDeepEqual(extraDirtyValues({ ...live, project: set() }), extraDirtyValues({ ...live, project: { name: "p", epsg: 28350 } }));
});

test("#5826 the section Report before Best intercepts was opened: the saved cut-off and, since #5848, the saved structure", () => {
  const points = [1, 2, 3].map((i) => ({ hole_id: "H1", assay: { sym: "Au", unit: "ppm", from: i, to: i + 1, value: i / 2 } }));
  const rule = savedRule(set(), [{ symbol: "Au", unit: "ppm" }]);
  assert.deepEqual(rule, { cutoffs: { Au: 0.7 }, trueWidth: { dipDir: 90, dip: 60 } });
  const r = reportIntercepts(points, rule);
  assert.deepEqual(r?.trueWidth, { dipDir: 90, dip: 60 });
  if (r) assert.equal(r.cutoff, 0.7);
});

let token = 0;
const assays = Array.from({ length: 40 }, (_, i) => ({ hole_id: "H" + (i % 4), from: i % 10, to: (i % 10) + 1, values: { Au: (i % 20) / 10 } }));
const collars = [0, 1, 2, 3].map((i) => ({ hole_id: "H" + i, x: i * 50, y: 0, z: 100, azimuth: 90, dip: -60, max_depth: 20 }));
async function panel(project) {
  const kept = [], key = `t5826-${++token}`;
  globalThis.__store = { project, customLayers: [], layers: {}, desurveyMethod: "minimum_curvature", getProjectToken: () => ({ key }), keepIntercepts: (update) => kept.push(update({}).intercepts) };
  let r;
  await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(BestIntercepts, { assays, assayElements: [{ symbol: "Au", unit: "ppm" }], collars, survey: [], layers: {}, onClose() {} }), { createNodeMock: () => null }); });
  const inputs = () => r.root.findAll((n) => n.type === "input");
  const named = (label) => inputs().find((n) => n.props["aria-label"] === label);
  const cutoff = () => r.root.findAll((n) => n.type === "label" && JSON.stringify(n.children.filter((c) => typeof c === "string")).includes("Cut-off"))[0].findByType("input");
  const trueWidth = () => r.root.findAll((n) => n.type === "label" && n.children.includes("True width"))[0].findByType("input");
  return { r, kept, named, cutoff, trueWidth, done: () => TestRenderer.act(async () => r.unmount()) };
}

test("#5826 a reopened project: the panel shows the saved cut-off and structure", async () => {
  const p = await panel(set());
  assert.equal(String(p.cutoff().props.value), "0.7");
  assert.equal(p.trueWidth().props.checked, true);
  assert.equal(String(p.named("Structure dip direction").props.value), "90");
  assert.equal(String(p.named("Structure dip").props.value), "60");
  assert.deepEqual(p.kept, [], "opening the panel writes nothing");
  const said = p.r.root.findAll((n) => n.type === "summary").map((n) => n.children.join("")).join();
  assert.match(said, /True width \(dip \u206660° → 090°\u2069\)/, "the saved dip shows on the closed fold");
  await p.done();
});

test("#5826 an older project: as before, and nothing is written until the user sets something", async () => {
  const p = await panel({ name: "old", epsg: 28350 });
  assert.equal(p.trueWidth().props.checked, false);
  assert.equal(p.named("Structure dip"), undefined);
  assert.deepEqual(p.kept, []);
  // clicked into and left as it was: the suggestion is not saved as the user's own
  const was = String(p.cutoff().props.value);
  await TestRenderer.act(async () => p.cutoff().props.onBlur({ target: { value: was } }));
  assert.deepEqual(p.kept, [], "a box only left writes nothing");
  await TestRenderer.act(async () => p.trueWidth().props.onChange({ target: { checked: true } }));
  assert.deepEqual(p.kept, [{ trueWidth: { on: true, dipDir: "", dip: "" } }]);
  const box = p.cutoff();
  await TestRenderer.act(async () => { box.props.onChange({ target: { value: "1.2" }, currentTarget: { value: "1.2" } }); });
  await TestRenderer.act(async () => { p.cutoff().props.onBlur?.({ target: { value: "1.2" }, currentTarget: { value: "1.2" } }); });
  assert.deepEqual(p.kept.at(-1), { cutoffs: { Au: { v: 1.2, unit: "ppm" } } });
  await p.done();
  // #5883: Enter takes the suggested number as the user's own, so it is saved with the project
  const q = await panel({ name: "taken", epsg: 28350 }), shown = q.cutoff().props.value;
  await TestRenderer.act(async () => q.cutoff().props.onKeyDown({ key: "Enter", preventDefault() {}, currentTarget: { value: shown } }));
  assert.deepEqual(q.kept, [{ cutoffs: { Au: { v: Number(shown), unit: "ppm" } } }]);
  await q.done();
});
