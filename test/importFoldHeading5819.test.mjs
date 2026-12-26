// TASKS.csv #5819 — metres or feet can sit under "Fine-tune…" in the import window, and the closed fold's heading did not say so. The heading now
// lists what the fold holds for this file. SYNTHETIC data only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-fold5819-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
const entry = path.join(dir, "entry.jsx"), out = path.join(dir, "modal.mjs");
writeFileSync(entry, `export { StoreProvider } from ${abs("src/lib/store.jsx")};\nexport { default as M } from ${abs("src/components/ImportMappingModal.jsx")};\n`);
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".wasm": "empty" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { StoreProvider, M } = await import(pathToFileURL(out).href);

const heading = (target, row, extra = {}) => {
  const headers = Object.keys(row), rows = [row, row];
  const modal = { target, fileName: "t.csv", headers, allRows: rows, sampleRows: rows, rowCount: 2, units: "m", mapping: Object.fromEntries(headers.map((k) => [k, k])), ...extra };
  const html = renderToStaticMarkup(React.createElement(StoreProvider, null, React.createElement(M, { modal, projectEpsg: 28350, onChange: () => {}, onCommit: () => {}, onCancel: () => {} })));
  const fold = /<details[^>]*data-advanced-fold[^>]*><summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/.exec(html);
  return { text: fold[1].replace(/<[^>]*>/g, ""), unitsInside: fold[2].includes('data-need="units"') };
};
const collar = { hole_id: "H1", x: 500000, y: 7100000, z: 300, length: 40, dip: -60, azimuth: 90 };

test("#5819 units under the fold are named in its heading", () => {
  const c = heading("collars", collar);
  assert.equal(c.unitsInside, true);
  assert.equal(c.text, "Fine-tune… (units, rows, extra fields, per-row CRS, elevation shift, mine grid)");
});

test("#5819 the heading lists only what this file's fold holds", () => {
  assert.equal(heading("litho", { hole_id: "H1", from: 0, to: 2, value: "AND" }).text, "Fine-tune… (units, rows, extra fields)");
});

test("#5819 units asked for above the fold are not listed in it", () => {
  const { length, ...rest } = collar; // the header says feet: the unit is said in the amber box, above the fold
  const c = heading("collars", { ...rest, length_ft: length }, { units: undefined, mapping: { hole_id: "hole_id", x: "x", y: "y", z: "z", length: "length_ft", dip: "dip", azimuth: "azimuth" } });
  assert.equal(c.unitsInside, false);
  assert.equal(c.text, "Fine-tune… (rows, extra fields, per-row CRS, elevation shift, mine grid)");
});
