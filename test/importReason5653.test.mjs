// TASKS.csv #5653 (usability review of v0.2.40) — with Easting unmapped, Options showed a ticked Columns step and a dead Import button. A step
// with something missing has no tick, and the first reason stands beside Import on either step and takes you to the control.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-reason5653-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
const entry = path.join(dir, "entry.jsx"), out = path.join(dir, "modal.mjs");
writeFileSync(entry, `export { StoreProvider } from ${abs("src/lib/store.jsx")};\nexport { default as M } from ${abs("src/components/ImportMappingModal.jsx")};\nexport { default as StepDialog, StepBar } from ${abs("src/components/StepDialog.jsx")};\n`);
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".wasm": "empty" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { StoreProvider, M, StepDialog, StepBar } = await import(pathToFileURL(out).href);
const h = React.createElement;

const collar = { hole_id: "H1", x: 500000, y: 7100000, z: 300, length: 40, dip: 60, azimuth: 90 };
const dialog = (mapping, azimuthRef, azimuthDate) => {
  const headers = Object.keys(collar), rows = [collar];
  const modal = { target: "collars", fileName: "c.csv", headers, allRows: rows, sampleRows: rows, rowCount: 1, units: "m",
    mapping: { ...Object.fromEntries(headers.map((k) => [k, k])), ...mapping }, azimuthRef, azimuthDate };
  return renderToStaticMarkup(h(StoreProvider, null, h(M, { modal, projectEpsg: 28350, onChange: () => {}, onCommit: () => {}, onCancel: () => {} })));
};
const saysBesideImport = (html, text) => {
  const hint = /<div id="(step-hint-\d)"[^>]*>(.*?)<\/div>/.exec(html);
  assert.ok(hint && hint[2].includes(text) && /<button/.test(hint[2]), `${text}: ${hint?.[2]}`);
  assert.match(html, new RegExp(`<button[^>]*disabled=""[^>]*aria-describedby="${hint[1]}"`));
};

test("the first thing missing is said beside Import, as a button that goes to it", () => {
  saysBesideImport(dialog({ x: "" }, "grid"), "Choose the Easting (X) column");
  saysBesideImport(dialog({}, ""), "Choose how azimuths were measured");
  saysBesideImport(dialog({}, "magnetic", ""), "Type the survey date");
  saysBesideImport(dialog({ x: "", y: "" }, ""), "Choose the Easting (X) column"); // columns first
  assert.doesNotMatch(dialog({}, "grid"), /id="step-hint-0"/);
});

test("a passed step with something missing has no tick", () => {
  const bar = (missing) => renderToStaticMarkup(h(StepBar, { steps: [{ key: "a", label: "Columns", missing }, { key: "b", label: "Options" }], at: 1, onAt: () => {}, label: "x" }));
  assert.ok(bar(false).includes("✓"));
  assert.ok(!bar(true).includes("✓") && bar(true).includes(">!<"));
  const s = renderToStaticMarkup(h(StepDialog, { title: "t", onClose: () => {}, at: 0, onAt: () => {}, steps: [{ key: "a", label: "A", render: () => null, hint: "plain", primary: { label: "Go", disabled: true } }] }));
  assert.match(s, /<div id="step-hint-0"[^>]*>plain<\/div>/, "a hint without a place to go stays text");
});

test("each reason has a control to go to", () => {
  const m = read("src/components/ImportMappingModal.jsx");
  for (const k of ["degrees", "north", "date", "units", "rows"]) assert.ok(m.includes(`on: "${k}"`) && m.includes(`data-need="${k}"`), k);
  assert.match(m, /data-need=\{f\.key\}/);
  assert.match(m, /key: "columns", label: tr\("Columns"\), missing: /);
});
