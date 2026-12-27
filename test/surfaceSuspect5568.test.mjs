// TASKS.csv #5568 — the surface-sample import asks about codes such as 9999, as the assay import does (#5531).
// Synthetic rows only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { suspectReader } from "../src/lib/suspectGrades.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-surface5568-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "modal.mjs");
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => ({ project: {}, surfaceElements: [] });", loader: "js" }));
} };
const built = await build({ entryPoints: [path.join(here, "..", "src", "components", "SurfaceImportModal.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore], external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "proj4"] });
writeFileSync(out, built.outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { default: SurfaceImportModal } = await import(pathToFileURL(out).href);

const rows = Array.from({ length: 200 }, (_, i) => ({ E: String(1000 + i), N: String(2000 + i), Au_ppm: String((1 + (i % 50)) / 10), Cu_ppm: "12" }));
rows[7].Au_ppm = "9999";
const modal = {
  fileName: "soil.csv", headers: ["E", "N", "Au_ppm", "Cu_ppm"], allRows: rows, mapping: { x: "E", y: "N" }, defaultMedium: "soil", sourceEpsg: "",
  elements: [{ symbol: "Au", header: "Au_ppm", unit: "ppm", checked: true }, { symbol: "Cu", header: "Cu_ppm", unit: "ppm", checked: true }],
};
const html = (m) => renderToStaticMarkup(React.createElement(SurfaceImportModal, { modal: m, onChange() {}, onCancel() {}, onCommit() {}, projectEpsg: 32609 }));
const importOff = (m) => /<button[^>]* disabled=""[^>]*>Import \d elements?</.test(html(m));

test("#5568 a 9999 among the grades holds Import until it is answered", () => {
  assert.equal(importOff(modal), true);
  assert.match(html(modal), /id="step-hint-0" role="status"[^>]*>Answer about codes\.</); // #5779: the reason stands beside Import
  assert.equal(importOff({ ...modal, suspectMode: "real" }), false);
  assert.equal(importOff({ ...modal, elements: [{ ...modal.elements[0], checked: false }, modal.elements[1]] }), false, "only ticked elements are asked about");
});

test("#5568 the answer is applied, and said", () => {
  const reader = (mode) => suspectReader((h) => [rows, h], mode);
  const cell = { value: 9999, qualifier: null };
  const gone = reader("missing");
  assert.equal(gone.note(), null);
  assert.equal(gone.answered(cell, "Au_ppm").value, null);
  assert.equal(gone.note(), "Left blank: Au_ppm 9999 ×1.");
  const over = reader("over");
  assert.deepEqual(over.answered(cell, "Au_ppm"), { value: 5, qualifier: ">", kind: "code_over" });
  assert.equal(over.note(), "Read as over range: Au_ppm 9999 ×1.");
  const kept = reader(undefined);
  assert.equal(kept.answered(cell, "Au_ppm").value, 9999);
  assert.equal(kept.note(), "Kept as grades: Au_ppm 9999 ×1. Check them.");
});

test("#5568 the surface import reads each grade with the answer", () => {
  const mod = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  const commit = mod.slice(mod.indexOf("const commitSurfaceImport"));
  assert.match(commit, /suspectReader\(/);
  assert.match(commit, /e\.symbol === LOI \? \w+ : suspect\.answered\(/);
  assert.match(commit, /suspect\.note\(\)/);
});
