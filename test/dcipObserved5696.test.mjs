// TASKS.csv #5696 / #5697 — 2D DC / IP: the mesh runs two cells past each end of the line, so the shown model was a block where the data are a
// trapezoid. The Observed section, its PNG / CSV and the Observed voxel now end at the first and last electrode used (the Extrapolated model stays
// whole), and the readings' outline is drawn on the section. Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { observedResult, readingsOutline, sectionTableRows, lineGeometry } from "../src/lib/dcip.js";
import { renderDcipSectionPng } from "../src/lib/dcipSectionImage.js";

// dipole-dipole, a = 50 m, n = 1..4, electrodes 0..500
const READINGS = [];
for (let n = 1; n <= 4; n++) for (let x = 0; x + 100 + n * 50 <= 500; x += 50) READINGS.push([x, x + 50, x + 50 + n * 50, x + 100 + n * 50]);
const ELECTRODES = Array.from({ length: 11 }, (_, i) => [i * 50, 100]);
// 14 columns: two past each end, as dcip2d's mesh has them; rows of 25 m from the ground down
function result(rows = 8) {
  const cells = { s: [], z: [], ds: [], dz: [], resistivity: [], support: [] };
  for (let col = 0; col < 14; col++) for (let row = 0; row < rows; row++) {
    cells.s.push(-75 + col * 50); cells.z.push(87.5 - row * 25); cells.ds.push(50); cells.dz.push(25); cells.resistivity.push(100 + col); cells.support.push(1);
  }
  return { kind: "dcip2d", cells, electrodes: ELECTRODES, phi_d: 30, target: 30, reachedTarget: true, iterations: 5, history: [] };
}
const obs = { readings: READINGS, rho: READINGS.map(() => 100), ip: null };
const range = (a) => [Math.min(...a), Math.max(...a)];

test("#5696: the cells shown are those between the end electrodes; an imported section keeps none and is left as it is", () => {
  const r = result(), seen = observedResult(r);
  assert.deepEqual(range(seen.cells.s), [25, 475]);
  assert.equal(seen.cells.s.length, 10 * 8);
  for (const [k, v] of Object.entries(seen.cells)) assert.equal(v.length, 80, k);
  assert.equal(r.cells.s.length, 112, "the run's own result is not changed");
  const imported = { ...r, electrodes: [] };
  assert.equal(observedResult(imported), imported);
});

test("#5696: the CSV and the PNG end at the end electrodes too", () => {
  const r = result(), rows = sectionTableRows(r, lineGeometry([500000, 6200000], [500500, 6200000]), 0.02);
  assert.deepEqual(range(rows.map((x) => x.distance_m)), [25, 475]);
  const rects = [], paths = [], texts = [];
  const g = new Proxy({}, { get: (t, k) => (k === "fillRect" ? (x, y, w, h) => rects.push([x, y, w, h]) : k === "lineTo" || k === "moveTo" ? (x, y) => paths.push([k, x, y]) : k === "createPattern" ? () => "hatch" : k === "fillText" ? (s, x, y) => texts.push([s, x, y]) : k === "measureText" ? () => ({ width: 10 }) : t[k] ?? (() => {})), set: (t, k, v) => { t[k] = v; return true; } });
  const was = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => g, toDataURL: () => "data:image/png;base64,AA" }) };
  try {
    const png = renderDcipSectionPng({ result: r, name: "L1", cutoff: 0.02, width: 1600, outline: readingsOutline(r, obs) });
    const legend = texts.find(([s]) => /^outline of the readings \(pseudo-depth, not a true depth\)$/.test(s));
    assert.ok(legend && legend[1] < 1000 && legend[2] < png.height, "the line is named in the legend, on the image");
  } finally { globalThis.document = was; }
  const cellRects = rects.filter(([, , w, h]) => w > 100 && w < 200 && h > 10); // 10 columns over ~1,450 px
  assert.equal(cellRects.length, 80);
  const [left, right] = [Math.min(...cellRects.map((q) => q[0])), Math.max(...cellRects.map((q) => q[0] + q[2]))];
  assert.ok(paths.some(([k, x]) => k === "moveTo" && Math.abs(x - left) < 1), "the outline starts at the first electrode, on the plot's left edge");
  assert.ok(paths.some(([k, x]) => k === "lineTo" && Math.abs(x - right) < 1), "and ends at the last one");
});

test("#5697: the outline goes from the first electrode, under the deepest readings, to the last, with no saw teeth", () => {
  const line = readingsOutline(result(8), obs);
  assert.deepEqual([line[0], line.at(-1)], [[0, 100], [500, 100]]);
  const z = line.map((p) => p[1]), low = Math.min(...z), i = z.indexOf(low), j = z.lastIndexOf(low);
  assert.equal(low, 100 - 125); // n = 4: half of 250 m
  for (let k = 1; k <= i; k++) assert.ok(z[k] <= z[k - 1], `down to the bottom: ${z.join(" ")}`);
  for (let k = i; k <= j; k++) assert.equal(z[k], low, "level along the bottom");
  for (let k = j + 1; k < z.length; k++) assert.ok(z[k] >= z[k - 1], `and up again: ${z.join(" ")}`);
  assert.ok(line.every((p, k) => !k || p[0] >= line[k - 1][0]), "left to right");
});

test("#5697: clipped at the model's bottom, without a reading left out, and on a line chained along the ground", () => {
  const shallow = readingsOutline(result(3), obs); // bottom at 25
  assert.equal(Math.min(...shallow.map((p) => p[1])), 25);
  assert.ok(shallow.some((p, k) => k && p[1] === 25 && shallow[k - 1][1] === 25), "runs along the bottom");
  const deepest = READINGS.map((r, i) => (r[2] - r[1] === 200 ? i : -1)).filter((i) => i >= 0);
  assert.equal(Math.min(...readingsOutline(result(8), { ...obs, leftOut: deepest }).map((p) => p[1])), 100 - 100);
  const sloped = { ...result(8), electrodes: ELECTRODES.map(([x, y]) => [x * 0.8, y]) };
  const line = readingsOutline(sloped, obs);
  assert.deepEqual([line[0][0], line.at(-1)[0], Math.min(...line.map((p) => p[1]))], [0, 400, 0]); // positions and separations as the run placed them
  assert.equal(readingsOutline({ ...result(), electrodes: [] }, obs), null);
  assert.equal(readingsOutline(result(), { readings: [], rho: [], ip: null }), null);
});

const runs = [];
globalThis.__engine = (request, o) => runs.push({ request, done: o.onDone });
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine(request, o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };

test("in the pane: the section and the Observed voxel end at the electrodes, the Extrapolated voxel stays whole, and the outline says what it is", async () => {
  const B = await buildStore([`export { default as Dcip } from "./src/components/DcipPanel.jsx";`, `export { keptIn, scopeOf } from "./src/lib/keptState.js";`].join("\n"), { plugins: [fake] });
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  const kept = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  kept.set("dcip.file", { name: "syn.csv", headers: ["A", "B", "M", "N", "Rho"], rows: READINGS.map(([a, b, m, n]) => ({ A: String(a), B: String(b), M: String(m), N: String(n), Rho: "100" })) });
  kept.set("dcip.mapping", { a: "A", b: "B", m: "M", n: "N", rho: "Rho" });
  kept.set("dcip.line", { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null });
  kept.set("dcip.opts", { cell: "50", depth: "200", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20, supportCutoff: 0.02, voxObserved: true, voxExtrapolated: true });
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props.action.onClick(); await until(() => runs.length === 1, "the run");
  runs[0].done({ ...result(), predicted: Array(READINGS.length).fill(100), standardDeviation: Array(READINGS.length).fill(5) });
  await until(() => v.s.voxelModels.length === 2, "the two voxels");

  const [observed, whole] = [v.s.voxelModels.find((m) => !/extrapolated/.test(m.name)), v.s.voxelModels.find((m) => /extrapolated/.test(m.name))];
  assert.deepEqual(range(observed.cells.map((c) => c.x - 500000)).map(Math.round), [25, 475]);
  assert.deepEqual(range(whole.cells.map((c) => c.x - 500000)).map(Math.round), [-75, 575]);
  assert.match(observed.params.voxel, /between the end electrodes/);

  const svg = v.root.find((n) => n.type === "svg" && /^Inverted/.test(n.props["aria-label"] || ""));
  assert.equal(svg.findAll((n) => n.type === "rect").length, 80 + 1, "80 cells and the hatch's own");
  const outline = svg.find((n) => n.type === "g" && n.props["data-outline"] !== undefined);
  assert.equal(outline.find((n) => n.type === "title").children.join(""), "Pseudo-depth is a plotting depth, not a true depth.");
  const xs = outline.find((n) => n.type === "polyline").props.points.split(" ").map((p) => Number(p.split(",")[0]));
  assert.deepEqual([xs[0], xs.at(-1)], [5, 315], "from edge to edge of the 320-wide section");
});
