// TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — TEM 1D in the main area: the noise level the run was given, drawn under the readings, and the section faded below the depth of
// investigation together with "Fade layers more uncertain than". SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { readTemText } from "../src/lib/temLines.js";
import { buildTemRequest } from "../src/lib/temInvert.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-tem5779-")), out = path.join(dir, "tem.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/TemInvertPanel.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx", ".css": "empty" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { Fit, layerAlpha } = await import(pathToFileURL(out).href);

const data = readTemText(["LINE_NO,E_UTM12N,N_UTM12N,ALT,D[0],D[1],D[2],D[3]", "100,540000,4930000,30,4e-9,-2e-9,1e-9,1e-9", "100,540030,4930000,30,8e-9,4e-9,2e-9,2e-9"].join("\n"), "SYNTHETIC.csv");
const group = data.groups.find((g) => g.role === "data") || data.groups[0], mat = (...rows) => ({ m: 4, v: Float64Array.from(rows.flat()) });
const req = (noise, errRel = 0.05) => buildTemRequest(data, { moments: [{ group, times: [0.1, 0.2, 0.4, 0.8], waveform: null, rampUs: 0 }], unit: "SI", system: { geom: "vmd", r: 13, h: 30 }, layers: { n: 5, first: 3, bottom: 60 }, noise, errRel });

test("the noise level is in the readings' own unit: the file's STD, else its NOISE, else the entered uncertainty, else none", () => {
  assert.deepEqual(req({ use: true, kind: "relative", mats: [mat([0.1, 0.5, 0.2, 0.2], [0.1, 0.1, 0.1, 0.1])], typed: true }).noise, [[400, 1000, 200, 200], [800, 400, 200, 200]]); // 0.1 x 4e-9 V = 400 pV
  assert.deepEqual(req({ use: true, kind: "absolute", mats: [mat([1e-10, 1e-10, 1e-10, 1e-10], [2e-10, 2e-10, 2e-10, 2e-10])] }).noise, [[100, 100, 100, 100], [200, 200, 200, 200]]);
  assert.deepEqual(req({ useFloor: true, floors: [[3e-10, 5e-10]], typed: true }).noise, [[300, 300, 300, 300], [500, 500, 500, 500]]); // one a station: a level line
  assert.deepEqual(req({ useFloor: false, floors: [[3e-10, 5e-10]], typed: true }).noise, [[200, 100, 50, 50], [400, 200, 100, 100]]); // the NOISE box cleared: 5 % of each reading
  assert.equal(req({ typed: false }).noise, null); assert.equal(req(null).noise, null);
});

test("asking for the noise level changes nothing in what the engine gets", () => {
  const n = { useFloor: true, floors: [[3e-10, 5e-10]] };
  assert.deepEqual(req({ ...n, typed: true }).request, req({ ...n, typed: false }).request);
});

test("the fit plot: the noise line is there only when the run had one", () => {
  const q = { times: [0.1, 0.2, 0.4], obs: [400, -2, 100], pred: [380, 190, 90], width: 400, height: 200 };
  const html = renderToStaticMarkup(React.createElement(Fit, { ...q, noise: [30, 30, 30] }));
  const ys = [...html.match(/data-line="noise" d="([^"]+)"/)[1].matchAll(/,([\d.]+)/g)].map((m) => m[1]);
  assert.equal(ys.length, 3); assert.equal(new Set(ys).size, 1, "a level noise is a level line");
  assert.equal((html.match(/<circle/g) || []).length, 2, "a reading at or below zero has no dot");
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(Fit, { ...q, noise: null })), /data-line="noise"/);
});

test("the two fades: below the depth of investigation 0.45, over the uncertainty 0.25, both 0.25, neither full", () => {
  assert.equal(layerAlpha({ sd: 0.05, fadeSd: 0, top: 10, doi: 40 }), 1);
  assert.equal(layerAlpha({ sd: 0.05, fadeSd: 0, top: 40, doi: 40 }), 0.45);
  assert.equal(layerAlpha({ sd: 0.4, fadeSd: 0.3, top: 10, doi: 40 }), 0.25);
  assert.equal(layerAlpha({ sd: 0.4, fadeSd: 0.3, top: 60, doi: 40 }), 0.25);
  assert.equal(layerAlpha({ sd: 0.4, fadeSd: 0, top: 60, doi: null }), 1, "no depth of investigation: nothing is faded for it");
});

test("where the models went is said when it is drawn, so it follows a change of language", () => {
  const src = readFileSync(path.join(root, "src/components/TemInvertPanel.jsx"), "utf8"), place = src.slice(src.indexOf("const placeModels = "), src.indexOf("const set = (patch)"));
  assert.ok(place.length > 100);
  assert.doesNotMatch(place, /\btr\(/, "no text in what is kept");
  assert.match(src, /\{placedText\(D\.placed\)\}/);
});
