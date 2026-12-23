// TASKS.csv #5406 — "Reload from database" repeats every choice of the first import: units, the local grid, the elevation shift, and the
// magnetic-north table a magnetic azimuth needs. The pipeline is run here with a mocked database.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { reprojectXY } from "../src/lib/reproject.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs5406-"));
const tables = {}; // name -> rows: what the mocked database holds
globalThis.window = { desktop: { dbLiveQuery: async (id, sql) => {
  const rows = tables[Object.keys(tables).find((t) => sql.includes(`"${t}"`))] || [];
  if (/COUNT/i.test(sql)) return { ok: true, rows: [{ n: rows.length }], fields: ["n"] };
  return { ok: true, rows: rows.map((r) => ({ ...r })), fields: Object.keys(rows[0] || {}) };
} } };

const stubs = { name: "assets", setup(b) {
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
const out = path.join(dir, "pipeline.mjs");
await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", "importPipelineImpl.js")], bundle: true, outfile: out, format: "esm", platform: "node",
  jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubs], banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
let launches = 0;
const launch = () => import(`${pathToFileURL(out).href}?${launches++}`); // a new copy, as after a restart: nothing loaded on demand yet
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

// a project held the way the store holds it, and the pipeline over it
async function app(start = {}) {
  const { makeImportPipeline } = await launch();
  const state = { collars: [], survey: [], layers: {}, project: { name: "Synthetic", epsg: 26909, crsSet: true }, dbImports: [], notices: [], ...start };
  const noop = () => {};
  const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
  const set = (key) => (f) => { state[key] = typeof f === "function" ? f(state[key]) : f; };
  const importStateRef = { get current() { return { collars: state.collars, survey: state.survey, layers: state.layers, project: state.project }; }, set current(v) { state.project = v.project; } };
  const run = (importModal) => {
    const ctx = any({ importModal, project: state.project, collars: state.collars, dbImports: state.dbImports, importStateRef, layerGroupsRef: { current: {} },
      sceneRef: { current: { getObjectByName: () => ({ add: noop }) } }, setCollars: set("collars"), setSurvey: set("survey"), setDbImports: set("dbImports"), setNotices: set("notices"),
      connectDb: async () => ({ ok: true, id: "live" }), dbConnections: [{ name: "syn", engine: "postgres" }] });
    const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, importQueueTotalRef: { current: 0 }, importActiveRef: { current: false },
      assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: [] }, batchRowsRef: { current: null }, viewerUiState: {} });
    return makeImportPipeline(ctx, h);
  };
  return { state, dialogImport: (modal) => run(modal).commitImport(), reload: () => run(null).reloadDbImports() };
}
const asked = (table, target, mapping, choices) => ({ target, mapping, headers: Object.keys(tables[table][0]), allRows: tables[table].map((r) => ({ ...r })), fileName: `db:${table}`,
  dbSource: { profile: "syn", schema: "public", table }, ...choices });
const places = (collars) => collars.map((c) => [c.hole_id, ...["x", "y", "z", "length"].map((k) => Math.round(c[k] * 100) / 100)]);

tables.collar_tbl = [
  { hole_id: "SYN-1", x: 1000, y: 2000, z: 3280.84, length: 328.084 },
  { hole_id: "SYN-2", x: 1100, y: 2050, z: 3290, length: 164.042 },
];
const GRID = "1000 2000 500000 6200000\n2000 2000 501000 6200000"; // a shift, no turn or scale
const collarChoices = { units: "ft", localGridOn: true, localGridText: GRID, zShift: 1000 };
const collarMap = { hole_id: "hole_id", x: "x", y: "y", z: "z", length: "length" };

test("#5406 a reload puts the collars where the first import did: feet, local grid and elevation shift", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  assert.deepEqual(places(first.state.collars)[0], ["SYN-1", 500000, 6200000, 2000, 100]);
  assert.equal(first.state.dbImports.length, 1, "the import is recorded");
  const again = await app({ dbImports: first.state.dbImports });
  await again.reload();
  assert.deepEqual(places(again.state.collars), places(first.state.collars), again.state.notices.join(" | "));
});

tables.survey_tbl = [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: -60 }, { hole_id: "SYN-1", depth: 30, azimuth: 92, dip: -61 }];
test("#5406 a reload in a new session converts magnetic azimuths as the first import did", async () => {
  const start = { collars: [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, length: 100 }] };
  const first = await app(start);
  await first.dialogImport(asked("survey_tbl", "survey", { hole_id: "hole_id", depth: "depth", azimuth: "azimuth", dip: "dip" }, { azimuthRef: "magnetic", azimuthDate: "2024-06-01", dipConvention: "neg_down" }));
  const want = first.state.survey.map((s) => Math.round(s.azimuth * 100) / 100);
  assert.ok(Math.abs(want[0] - 90) > 5, `turned from magnetic: ${want}`);
  const again = await app({ ...start, dbImports: first.state.dbImports });
  await again.reload();
  assert.deepEqual(again.state.survey.map((s) => Math.round(s.azimuth * 100) / 100), want, again.state.notices.join(" | "));
});

test("#5406 after the project's CRS changed, a reload converts from the control points' CRS; a second reload does the same", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const want = places(first.state.collars).map(([id, x, y, z, length]) => { const p = reprojectXY(x, y, 26909, 26910); return [id, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, z, length]; });
  let records = first.state.dbImports;
  for (let k = 0; k < 2; k++) { // the second reads what the first reload recorded
    const again = await app({ dbImports: records, project: { name: "Synthetic", epsg: 26910, crsSet: true } });
    await again.reload();
    assert.deepEqual(places(again.state.collars), want, `${k}: ${again.state.notices.join(" | ")}`);
    records = again.state.dbImports;
  }
});

test("#5406 a record made before the control points' CRS was kept reloads into the project's", async () => {
  const first = await app();
  await first.dialogImport(asked("collar_tbl", "collars", collarMap, collarChoices));
  const old = first.state.dbImports.map((r) => ({ ...r, choices: { ...r.choices, gridEpsg: undefined } }));
  const again = await app({ dbImports: old });
  await again.reload();
  assert.deepEqual(places(again.state.collars), places(first.state.collars), again.state.notices.join(" | "));
});
