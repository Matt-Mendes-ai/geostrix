// TASKS.csv #5650 (usability review of v0.2.40) — the date and north choice were hidden with no azimuth column mapped, while Import
// still waited for them. One rule, importHasAzimuths, says what shows, what blocks, what the commit converts and what the project keeps.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { importHasAzimuths } from "../src/lib/azimuthRef.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-north5650-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
const entry = path.join(dir, "entry.jsx"), out = path.join(dir, "modal.mjs");
writeFileSync(entry, `export { StoreProvider } from ${abs("src/lib/store.jsx")};\nexport { default as M } from ${abs("src/components/ImportMappingModal.jsx")};\n`);
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".wasm": "empty" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { StoreProvider, M } = await import(pathToFileURL(out).href);
const h = React.createElement;

const importButton = (target, row, mapping, azimuthRef) => {
  const headers = Object.keys(row), rows = [row];
  const modal = { target, fileName: "t.csv", headers, allRows: rows, sampleRows: rows, rowCount: 1, units: "m",
    mapping: { ...Object.fromEntries(headers.map((k) => [k, k])), ...mapping }, azimuthRef };
  const html = renderToStaticMarkup(h(StoreProvider, null, h(M, { modal, projectEpsg: 28350, onChange: () => {}, onCommit: () => {}, onCancel: () => {} })));
  return /<button[^>]*data-autofocus[^>]*>/.exec(html)[0];
};
const collar = { hole_id: "H1", x: 500000, y: 7100000, z: 300, length: 40, dip: 60, azimuth: 90 };
const pick = { hole_id: "H1", depth: 4, type: "FLT", alpha: 45, beta: 30 };
const structureMap = { value: "type", azimuth: "", strike: "", dip: "" };

test("which imports have azimuths", () => {
  assert.equal(importHasAzimuths("collars", { azimuth: "az" }), true);
  assert.equal(importHasAzimuths("collars", { azimuth: "" }), false);
  assert.equal(importHasAzimuths("survey", { azimuth: "az" }), true);
  assert.equal(importHasAzimuths("structure", { strike: "s" }), true, "a strike is a compass bearing too");
  assert.equal(importHasAzimuths("structure", { alpha: "a", beta: "b" }), false, "core angles are not");
  assert.equal(importHasAzimuths("litho", { azimuth: "az" }), false);
});

test("a magnetic choice does not block a collar import with no azimuth column mapped", () => {
  assert.doesNotMatch(importButton("collars", collar, { azimuth: "" }, "magnetic"), /disabled/);
  assert.match(importButton("collars", collar, {}, "magnetic"), /disabled/, "mapped again, the date is asked again");
  assert.match(importButton("collars", collar, {}, ""), /disabled/, "and an unchosen north");
});

test("core angles alone ask for no north", () => {
  assert.doesNotMatch(importButton("structure", pick, structureMap, ""), /disabled/);
  assert.match(importButton("structure", { ...pick, strike: 10 }, { ...structureMap, strike: "strike" }, ""), /disabled/);
});

test("the commit, the queued ask and the kept north follow the same rule", () => {
  const u = read("src/modules/viewer/importPipelineImpl.js");
  assert.match(u, /const hasAz = importHasAzimuths\(target, mapping\);/);
  assert.match(u, /const azimuthRef = hasAz \? data\.azimuthRef : "", azimuthGridEpsg = hasAz \? data\.azimuthGridEpsg : "";/);
  assert.match(u, /const northToAsk = \(target, mapping\) => importHasAzimuths\(target, mapping\) && !keptNorth\(target\)\.azimuthRef;/);
  assert.match(u, /const azSeen = importHasAzimuths\(target, mapping\) \? detectAzimuthRef\(headers, data\) : null;/);
});
