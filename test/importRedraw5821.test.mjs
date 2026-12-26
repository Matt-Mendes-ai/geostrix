// TASKS.csv #5821 — the import windows read the whole table again at every redraw (the pre-set row filter, the share of blank codes): 0.4 s a click on
// 400,000 rows of 34 columns. A redraw with the same table now reads only a bounded sample. SYNTHETIC data only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-redraw5821-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "const s = { project: { epsg: 28350, crsSet: true }, layers: {}, collars: [], goToModule() {} }; export const useStore = () => s;", loader: "js" }));
} };
const out = path.join(dir, "modals.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: 'export { default as Mapping } from "./src/components/ImportMappingModal.jsx"; export { default as Assay } from "./src/components/AssayImportModal.jsx";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore], external: ["react", "react-dom", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"],
  loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' } })).outputFiles[0].text);
// the dialog shell wants a page to hang its keys and focus on
const node = () => ({ addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, contains: () => false, style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } });
globalThis.document = { ...node(), activeElement: null, body: node(), documentElement: node(), createElement: node };
globalThis.window = { ...node(), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
const L = await import(pathToFileURL(out).href);
const React = (await import("react")).default, TestRenderer = (await import("react-test-renderer")).default;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const N = 40000, reads = new Map();
// a table whose cell reads are counted, column by column
const table = (make) => Array.from({ length: N }, (_, i) => Object.defineProperties({}, Object.fromEntries(Object.entries(make(i)).map(([k, v]) => [k, { enumerable: true, get() { reads.set(k, (reads.get(k) || 0) + 1); return v; } }]))));

async function redrawReads(Modal, modal, extra = {}) {
  const el = (m) => React.createElement(Modal, { modal: m, projectEpsg: 28350, onChange() {}, onCommit() {}, onCancel() {}, ...extra });
  let r;
  await TestRenderer.act(async () => { r = TestRenderer.create(el(modal), { createNodeMock: () => null }); });
  reads.clear();
  await TestRenderer.act(async () => { r.update(el({ ...modal })); });
  const seen = new Map(reads);
  await TestRenderer.act(async () => r.unmount());
  return seen;
}

test("#5821 the drillhole import window: a redraw does not read the table again", async () => {
  const rows = table((i) => ({ hole_id: "H" + (i % 200), from: String(i % 500), to: String((i % 500) + 1), code: ["AND", "DAC", "QV"][i % 3], status: ["new", "old"][i % 2] }));
  const modal = { target: "litho", fileName: "t.csv", headers: ["hole_id", "from", "to", "code", "status"], allRows: rows, sampleRows: rows.slice(0, 5), rowCount: N, units: "m",
    mapping: { hole_id: "hole_id", from: "from", to: "to", value: "code" } };
  const seen = await redrawReads(L.Mapping, modal);
  for (const k of ["code", "status"]) assert.ok((seen.get(k) || 0) <= 2500, `${k}: ${seen.get(k)} reads for one redraw of ${N} rows`);
});

test("#5821 the assay import window: the same", async () => {
  const rows = table((i) => ({ hole_id: "H" + (i % 200), from: String(i % 500), to: String((i % 500) + 1), au_ppm: "0.1", status: ["new", "old"][i % 2] }));
  const modal = { target: "assays", fileName: "a.csv", headers: ["hole_id", "from", "to", "au_ppm", "status"], allRows: rows, sampleRows: rows.slice(0, 5), rowCount: N, units: "m", format: "wide",
    mapping: { hole_id: "hole_id", from: "from", to: "to" }, elements: [{ symbol: "Au", header: "au_ppm", mainHeader: "au_ppm", unit: "ppm", checked: true }], qc: {} };
  const seen = await redrawReads(L.Assay, modal);
  assert.ok((seen.get("status") || 0) <= 2500, `status: ${seen.get("status")} reads for one redraw of ${N} rows`);
});
