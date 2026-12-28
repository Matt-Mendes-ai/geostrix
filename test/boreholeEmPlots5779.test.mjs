// TASKS.csv #5779 (group 14) — Borehole EM's plots in the main area: every component side by side on one depth axis, the layers' channel thicker in each, a negative reading as an open ring. SYNTHETIC.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-bhem5779-")), out = path.join(dir, "bhem.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/BoreholeEmPane.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx", ".css": "empty" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { Profiles, Decay } = await import(pathToFileURL(out).href);
const st = (depth, ...values) => ({ depth, values }), src = { nch: 3, comps: { A: [st(10, 100, 10, 1), st(20, 90, 8, -1), st(40, 80, 7, 0.5)], U: [st(10, 5, -2, -1), st(20, 4, -1, 1)] } };

test("each component has its own panel on one depth axis, the chosen channel is the thick line in each", () => {
  const html = renderToStaticMarkup(React.createElement(Profiles, { src, comps: ["A", "U"], depths: [10, 20, 40], sel: 20, ch: 2, onPick() {}, width: 600, height: 400 }));
  assert.deepEqual([...html.matchAll(/data-component="(\w)"/g)].map((m) => m[1]), ["A", "U"]);
  assert.equal((html.match(/stroke-width="2.4"/g) || []).length, 2);
  const parts = html.split("data-component=").slice(1), depthOf = (p) => p.match(/<path d="M[\d.]+,([\d.]+)L[\d.]+,([\d.]+)/).slice(1);
  assert.deepEqual(depthOf(parts[0]), depthOf(parts[1])); // the same depth stands at the same height in both, though U stops at 20 m
});

test("the decay: a negative reading is an open ring, the line stands at the layers' channel", () => {
  const html = renderToStaticMarkup(React.createElement(Decay, { rows: [{ comp: "A", values: [90, 8, -1] }], times: [0.1, 1, 10], nch: 3, ch: 2, width: 300, height: 300 }));
  assert.equal((html.match(/<circle/g) || []).length, 3); assert.equal((html.match(/fill="var\(--color-bg\)"/g) || []).length, 1); assert.match(html, />CH2</);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(Decay, { rows: [], times: null, nch: 3, ch: null, width: 300, height: 300 })), /NaN|CH/);
});
