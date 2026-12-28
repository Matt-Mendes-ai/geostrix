// TASKS.csv #5988 — the hole-out check's window says when the variogram was fitted with the left-out hole in it (only the CSV did), and lists the errors by
// hole, worst first by their part of the total squared error; the check's CSV has the same figures. No existing figure changes. Made-up holes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { crossValidate } from "../src/lib/estimation.js";
import * as rows from "../src/lib/crossValRows.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-byHole5988-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, (await build({ entryPoints: [path.join(src, "components/GradeEstimationCrossVal.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent",
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } })).outputFiles[0].text);
await stop();
const CrossVal = (await import(pathToFileURL(out).href)).default;

const pts = []; for (let h = 10; h < 22; h++) for (let i = 0; i < 6; i++) pts.push({ hole_id: `DH-23-0${h}`, x: (h - 10) * 25, y: 0, z: -2 * i, value: h === 15 ? 20 + i : 1 + (h % 4) + i / 3, length: 2 });
const opts = { method: "ok", searchRadius: 200, minSamples: 1, maxSamples: 16, minHoles: 1, cellSize: { dx: 10, dy: 10, dz: 5 }, variogram: { model: "spherical", nugget: 0.1, sill: 2, range: 80, fitted: true } };
const LOW = "Variogram fitted with the tested hole too: the error can read low.";
const sum = (a) => a.reduce((s, v) => s + v, 0);

test("#5988 the errors by hole: worst first by their part of the squared error, and they add up to the pooled ones", () => {
  const r = crossValidate(pts, opts), by = rows.errorsByHole(r), pooled = rows.crossValStats(r.actual, r.estimate), average = rows.crossValStats(r.actual, r.average);
  assert.equal(by.length, 12); assert.equal(by[0].hole, "DH-23-015", "the rich hole carries the most");
  assert.deepEqual(by.map((h) => h.share), by.map((h) => h.share).sort((a, b) => b - a));
  assert.ok(Math.abs(sum(by.map((h) => h.share)) - 1) < 1e-12); assert.equal(sum(by.map((h) => h.n)), r.n);
  assert.ok(Math.abs(Math.sqrt(sum(by.map((h) => h.n * h.rmse ** 2)) / r.n) - pooled.rmse) < 1e-12);
  assert.ok(Math.abs(Math.sqrt(sum(by.map((h) => h.n * h.averageRmse ** 2)) / r.n) - average.rmse) < 1e-12, "the plain average, on the same composites");
  const hand = r.holeIds.map((id, k) => [id, k]).filter(([id]) => id === "DH-23-015").map(([, k]) => (r.estimate[k] - r.actual[k]) ** 2);
  assert.ok(Math.abs(by[0].rmse - Math.sqrt(sum(hand) / hand.length)) < 1e-12);
});

test("#5988 no error at all, and composites with no hole", () => {
  const flat = { n: 2, holeIds: ["B", "A"], actual: [1, 1], estimate: [1, 1], average: [1, 1] };
  assert.deepEqual(rows.errorsByHole(flat).map((h) => [h.hole, h.share]), [["A", 0], ["B", 0]]);
  assert.deepEqual(rows.errorsByHole({ n: 2, holeIds: [null, null], actual: [1, 1], estimate: [2, 4], average: [1, 1] }).map((h) => [h.hole, h.n]), [[null, 1], [null, 1]], "each its own, as in the check");
  assert.deepEqual(rows.errorsByHole({ n: 0 }), []);
});

test("#5988 the check's CSV has each hole's figures; its first columns are as they were", () => {
  const r = crossValidate(pts, opts), csv = rows.crossValRows(r, { symbol: "Au" }), by = rows.errorsByHole(r);
  assert.deepEqual(Object.keys(csv[0]), ["hole_id", "x", "y", "z", "Au_actual", "Au_estimate", "error", "Au_other_holes_average", "hole_composites", "hole_rmse", "hole_average_rmse", "hole_squared_error_pct"]);
  for (const q of csv) { const h = by.find((x) => x.hole === q.hole_id); assert.deepEqual([q.hole_composites, q.hole_rmse, q.hole_average_rmse, q.hole_squared_error_pct], [h.n, h.rmse, h.averageRmse, 100 * h.share]); }
});

const text = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(text).join("") : (n?.children || []).map(text).join(""));
async function shown(o = {}, points = pts, tick = false) {
  let r; const run = { points, opts: { ...opts, ...o } };
  const until = async () => { for (let i = 0; i < 100; i++) { await TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, 50)); }); if (r.root.findAll((n) => n.type === "div" && n.props["data-hole-out-line"] != null).length) return; } throw new Error("no check"); };
  await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(CrossVal, { run, params: {}, symbol: "Au", unit: "g/t", method: run.opts.method })); }); await until();
  if (tick) { await TestRenderer.act(async () => r.root.findByType("input").props.onChange({ target: { checked: true } })); await TestRenderer.act(async () => r.root.findAll((n) => n.type === "button" && text(n) === "Run")[0].props.onClick()); await until(); }
  return r;
}

test("#5988 the window says it only for a variogram fitted from the data with every hole in it", async () => {
  const says = async (...a) => { const r = await shown(...a), t = text(r.toJSON()); TestRenderer.act(() => r.unmount()); return t.includes(LOW); };
  assert.equal(await says(), true);
  assert.equal(await says({}, pts, true), false, "fitted again without each hole");
  assert.equal(await says({ variogram: { ...opts.variogram, fitted: false } }), false, "typed");
  assert.equal(await says({ method: "idw2" }), false);
});

test("#5988 the window's list: the first five holes, the rest behind a fold", async () => {
  const r = await shown(), by = rows.errorsByHole(crossValidate(pts, opts)), body = (t) => t.findAllByType("tr").filter((x) => x.findAllByType("td").length).map((x) => x.findAllByType("td").map(text));
  const [first, rest] = r.root.findAllByType("table"), sig = rows.sigText, line = (h) => [h.hole, String(h.n), sig(h.rmse), sig(h.averageRmse), `${h.share < 0.005 ? "<1" : Math.round(100 * h.share)} %`];
  assert.deepEqual(first.findAllByType("th").map(text), ["Hole", "Composites", "RMSE, g/t", "Plain average", "Error share"]);
  assert.deepEqual(body(first), by.slice(0, 5).map(line)); assert.deepEqual(body(rest), by.slice(5).map(line));
  assert.equal(text(r.root.findByType("summary")), "7 more"); assert.equal(r.root.findByType("details").props.open, undefined);
  TestRenderer.act(() => r.unmount());
  const few = await shown({}, pts.filter((p) => p.hole_id < "DH-23-016")); // six holes: all shown, no fold for one
  assert.equal(few.root.findAllByType("details").length, 0); assert.equal(body(few.root.findByType("table")).length, 6);
  TestRenderer.act(() => few.unmount());
});

test("#5988 nothing by hole goes to the model", () => {
  const r = crossValidate(pts, opts), k = rows.holeOutRecord({ opts }, { ...r, averageRmse: 1 }, { element: "Au", unit: "g/t" });
  assert.doesNotMatch(JSON.stringify(k), /DH-23|share/);
});
