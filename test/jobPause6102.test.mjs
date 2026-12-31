// TASKS.csv #6102 — a long job stops for a moment so the window can draw and take a key. Each stop was a setTimeout(0), and a minimized window's timers run about once a second (once a minute after five minutes):
// five metals' estimate stopped 76 times. The stops are compactTable.js's nextTask, a message: as many as before, the same results.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { compositeDownholeSliced, samplePointsSliced } from "../src/lib/compositeSliced.js";
import { scanAssayColumns } from "../src/lib/assayColumnScan.js";
import { runDataQC, runDataQCSliced } from "../src/lib/dataQC.js";
import { mapInChunks } from "../src/lib/mapInChunks.js";
import { packPointsSliced } from "../src/lib/pointColumns.js";
import { cellsFromColumns, cellsFromColumnsSliced } from "../src/lib/estimationCells.js";
import { filterSliced } from "../src/lib/estimateSet.js";
import { groundColumns } from "../src/lib/viewer/shellPost.js";
import { parseTableText, parseTableTextSliced } from "../src/lib/tabular.js";
import { desurveyHole } from "../src/lib/desurvey.js";

async function watched(f) {
  const timer = globalThis.setTimeout, Channel = globalThis.MessageChannel, seen = { timers: 0, messages: 0 };
  globalThis.setTimeout = (g, ms, ...a) => { if (!ms) seen.timers++; return timer(g, ms, ...a); };
  globalThis.MessageChannel = class extends Channel { constructor() { super(); seen.messages++; } };
  try { seen.out = await f(); } finally { globalThis.setTimeout = timer; globalThis.MessageChannel = Channel; }
  return seen;
}
const collars = Array.from({ length: 60 }, (_, i) => ({ hole_id: `H${i}`, x: 500000 + i * 40, y: 6200000, z: 900, azimuth: 90, dip: 60, length: 100, attrs: {} }));
const assays = collars.flatMap((c) => Array.from({ length: 50 }, (_, k) => ({ hole_id: c.hole_id, from: k * 2, to: k * 2 + 2, values: { Au: ((k * 7) % 13) / 4, Cu: k * 3 }, source: "assay" })));
const intervals = () => compositeDownholeSliced(assays, "Au", "ppm", { Au: "ppm" }, { length: 4, minCoverage: 0.5 }, { rowsPerSlice: 500 });
const qc = { project: { name: "t" }, collars, survey: [], layers: {}, boundaries: [], assays, assayElements: [{ symbol: "Au", unit: "ppm" }], customLayers: [], terrain: null };
const N = 5000, cols = () => { const f = () => Float64Array.from({ length: N }, (_, i) => i), u = () => new Uint16Array(N).fill(3); return { n: N, dx: 10, dy: 10, dz: 10, x: f(), y: f(), z: f(), value: f(), nSamples: u(), nHoles: u() }; };
const csv = "hole_id,from,to,Au\n" + Array.from({ length: 40000 }, (_, i) => `H${i % 90},${i},${i + 1},${i / 7}`).join("\n");

for (const [name, run, plain] of [
  ["compositing", intervals], ["placing the composites", async () => samplePointsSliced(await intervals(), collars, [], desurveyHole, "minimum", { rowsPerSlice: 200 })],
  ["the scan of an assay file's columns", () => scanAssayColumns(assays.map((a) => ({ Au: a.values.Au, Cu: a.values.Cu })), ["Au", "Cu"], { chunk: 500 })],
  ["Data QC", () => runDataQCSliced(qc, { sliceMs: 0 }), () => runDataQC(qc)],
  ["building an import's rows", () => mapInChunks(assays, (r, i) => [r.hole_id, i], { chunk: 500 }), () => assays.map((r, i) => [r.hole_id, i])],
  ["packing the samples for the worker", () => packPointsSliced(assays.map((a) => ({ hole_id: a.hole_id, x: a.from, value: a.values.Au })), { budgetMs: 0, sliceRows: 500 })],
  ["the worker's blocks as cells", () => cellsFromColumnsSliced(cols(), { slice: 1000 }), () => cellsFromColumns(cols())],
  ["trimming the blocks", () => filterSliced(assays, (a) => a.values.Au > 1, { ms: 0 }), () => assays.filter((a) => a.values.Au > 1)],
  ["the ground over a grade shell", () => groundColumns((x, y) => x + y, { xmin: 0, xmax: 1000, ymin: 0, ymax: 1000, zmin: 0, zmax: 100 }, 20, { slice: 500 })],
  ["reading a table", async () => (await parseTableTextSliced(csv)).rows, () => parseTableText(csv).rows],
]) test(`no stop is a timer: ${name}`, async () => {
  const seen = await watched(run);
  assert.equal(seen.timers, 0, `${seen.timers} timers`); assert.ok(seen.messages > 0, "it stops");
  if (plain) assert.deepEqual(seen.out, plain());
});

// what still waits with a zero timer on purpose. A new one in a long job belongs in nextTask / budgetPause
const ON_PURPOSE = new Map(Object.entries({
  "BoreholeEmPane.jsx": "the busy line is drawn first", "DcipPanel.jsx": "the busy line is drawn first", "FdemPane.jsx": "the busy line is drawn first", "MtSoundingsPane.jsx": "the busy line is drawn first", "TemPane.jsx": "the busy line is drawn first",
  "GeophysicsModule.jsx": "the busy line is drawn first", "leaveGuard.js": "the next render", "store.jsx": "the next render", "importPipelineImpl.js": "the commit in a task of its own", "sampleWa.js": "after a download", "sampleGsqGeophysics.js": "after a download",
  "drillPlannerClient.js": "only where no worker starts", "rasterImagesReproject.js": "one between pictures: measured minimized, no gain without it",
  "drillholeScene.js": "the 3D scene, not one of the long jobs", "sqlTables.js": "not measured", "correlationClient.js": "two pauses at most: measured minimized, not slower",
}));
test("no other file waits for a zero timer", () => {
  const found = [], walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.jsx?$/.test(e.name) && /new Promise\(\(?(\w+)\)? => setTimeout\(\1, 0\)\)/.test(fs.readFileSync(p, "utf8").replace(/^\s*\/\/.*$/gm, ""))) found.push(e.name); } };
  walk(new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  assert.deepEqual(found.filter((f) => !ON_PURPOSE.has(f)), []);
});
