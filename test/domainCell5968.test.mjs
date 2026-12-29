// TASKS.csv #5968 (left open in #5932) — with the Cell box on "suggested" the domain update ran at the 50 m default while the shell above it was built at the suggested size. Now both
// run at one size; a typed one stays as it is. Checked through the runs' own code on synthetic holes. Made-up hole ids.
import { mkTemp } from "./helpers/mkTemp.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import * as THREE from "three";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs";

globalThis.localStorage = { getItem: () => null, setItem() {} };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-domcell5968-")), out = path.join(dir, "cell.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: `export { runDomainUpdate } from "./src/modules/viewer/domainUpdateRun.js"; export { plannedShellCell } from "./src/modules/viewer/useShellCell.js";`, resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { runDomainUpdate, plannedShellCell } = await import(pathToFileURL(out).href);

// 4 x 4 vertical holes `gap` m apart, 2 % Cu over `thick` m from 40 m down in the inner ones; the last row of holes is the new drilling
function holes(gap, thick) {
  const collars = [], survey = [], assays = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const id = i === 2 ? `N-${j}` : `T-${i}-${j}`, inner = i > 0 && i < 3 && j > 0 && j < 3;
    collars.push({ hole_id: id, x: 1000 + i * gap, y: 2000 + j * gap, z: 500, azimuth: 0, dip: 90, length: 120 }); survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
    for (let d = 0; d < 120; d += 2) assays.push({ hole_id: id, from: d, to: d + 2, values: { Cu: inner && d >= 40 && d < 40 + thick ? 2 : 0.05 } });
  }
  return { collars, survey, assays };
}
const plan = (h, over = {}) => plannedShellCell({ samplesKey: "k", symbol: "Cu", cutoff: 1, elementUnits: { Cu: "%" }, ...h, layers: { litho: [] }, customLayers: [], visibleHoles: {}, modelArea: "all", implicitMeshesRef: { current: {} }, desurveyMethod: "minimumCurvature", includeQAQC: false,
  useComposites: true, compositeLength: 2, minCoverage: 0.5, height: "", flatReach: "", searchRadius: 100, padding: 25, shellMode: "tight", budget: 1000000, ...over });
async function update(h, over = {}) {
  const gap = h.collars[4].x - h.collars[0].x, geo = new THREE.BoxGeometry(gap, 40, gap).translate(1000 + 1.5 * gap, 440, -(2000 + 1.5 * gap)), said = [], surfaces = [];
  const id = await runDomainUpdate({ implicitSurfaces: [{ id: "old", name: "Old (imported)", type: "imported" }], implicitMeshesRef: { current: { old: { geometry: geo } } }, implicitGroupRef: { current: { add() {} } }, originRef: { current: { x: 0, y: 0, z: 0 } },
    setImplicitSurfaces: (f) => surfaces.push(...f([])), setNotices: (f) => said.push(...f([])), ...h, assayElements: [{ symbol: "Cu", unit: "%" }], desurveyMethod: "minimumCurvature", numericIncludeQAQC: false, numericCompositeLength: 2, numericMinCoverage: 0.5, numericMaxBlocks: 1000000, ...over },
  { surfaceId: "old", select: { mode: "list", ids: h.collars.map((c) => c.hole_id).filter((x) => x.startsWith("N-")) }, symbol: "Cu", cutoff: 1 });
  return { id, p: surfaces[0]?.params, said: said.map((n) => String(n.text || n)) };
}

for (const [name, h] of [["the hole spacing", holes(24, 40)], ["a thin body", holes(30, 4)]]) test(`untouched (${name}): the update runs at the cell the shell is built at`, async () => {
  const c = await plan(h); assert.ok(c.cell < 50, `the suggested cell: ${c.cell}`);
  const r = await update(h, { numericCellSize: 50, plannedCell: () => plan(h) }); // 50: what the box shows until its samples are placed
  assert.ok(r.p, r.said.join("; "));
  assert.deepEqual([r.p.cellSizeM, r.p.cellM?.[2] ?? r.p.cellSizeM], [c.cell, c.height ?? c.cell]);
});

test("a cell with its own height keeps it", async () => {
  const h = holes(24, 40), r = await update(h, { numericCellSize: 50, plannedCell: () => plan(h, { height: 5 }) });
  assert.deepEqual(r.p.cellM, [20, 20, 5]);
});

test("a typed size stays as it is", async () => {
  const r = await update(holes(24, 40), { numericCellSize: 50 });
  assert.equal(r.p.cellSizeM, 50); assert.equal(r.p.cellM, undefined);
});

test("over the block budget the cell grows, its shape kept, and the run says so", async () => {
  const h = holes(24, 40), r = await update(h, { numericMaxBlocks: 400, plannedCell: () => plan(h, { height: 5 }) });
  assert.ok(r.p.cellSizeM > 20 && Math.abs(r.p.cellM[2] / r.p.cellSizeM - 0.25) < 0.01, JSON.stringify(r.p.cellM));
  assert.ok(r.said.some((t) => /The block budget \(400\) makes .* m cells over this domain, not the 20 m asked/.test(t)), r.said.join("; "));
});

test("the pane hands the update the shell's own rule, only while nothing is typed", () => {
  const p = modellingPanesSource();
  assert.match(p, /useShellCell\(\{ enabled: [^}]*?, \.\.\.cellAsk, \.\.\.\(follow \? \{ padding: [^}]*\} : \{\}\) \}\)/);
  assert.match(p, /<DomainUpdateSection ctx=\{\{[^\n]*plannedCell: cellAuto \? \(\) => plannedShellCell\(cellAsk\) : null/);
});
