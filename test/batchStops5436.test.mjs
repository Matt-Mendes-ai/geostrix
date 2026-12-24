// TASKS.csv #5436 — several files or records imported one after another belong to the project they started in: with another one shown, the batch
// stops. Before, a question taken down read as Cancel for its own item and the loop went on into the project now shown.
import test from "node:test";
import assert from "node:assert/strict";
import { app, asked, asks, tables, cleanUp } from "./helpers/dbReloadHarness.mjs";
import { importOmfFile } from "../src/modules/viewer/omfImport.js";
import { importBatch } from "../src/lib/importBatch.js";

test.after(cleanUp);

test("a database reload asks nothing more and loads nothing once another project is shown", async () => {
  const rows = () => [{ hole_id: "SYN-1", depth: 5, value: "A" }];
  tables.pick_tbl = rows(); tables.vein_tbl = rows();
  const a = await app({ collars: [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, length: 100 }] });
  for (const t of ["pick_tbl", "vein_tbl"]) await a.dialogImport(asked(t, "custom", { hole_id: "hole_id", depth: "depth", value: "value" }, {}));
  a.state.customLayers = a.state.customLayers.map((l) => ({ ...l, rows: l.rows.map((r) => ({ ...r, value: "edited" })) }));
  tables.pick_tbl = tables.vein_tbl = [...rows(), { hole_id: "SYN-1", depth: 9, value: "B" }];
  const before = JSON.stringify(a.state.customLayers);
  asks.said.length = 0;
  Object.defineProperty(asks, "answer", { configurable: true, get: () => { a.state.moved = true; return null; } }); // taken down: the project changed
  await a.reload();
  assert.equal(asks.said.length, 1, "the second table is not asked about");
  assert.equal(JSON.stringify(a.state.customLayers), before);
});

test("an OMF read after another project was shown adds nothing", async () => {
  const added = [];
  const env = { project: { epsg: 26909, crsSet: true }, addOmfObject: (o) => added.push(o), addVoxelModel: (m) => added.push(m), setNotices: () => {},
    read: async () => ({ omfObjects: [{ kind: "points" }], voxelModels: [{ cells: [] }] }) };
  const file = { name: "syn.omf", size: 10, arrayBuffer: async () => new ArrayBuffer(10) };
  assert.deepEqual(await importOmfFile(file, { ...env, gone: () => true }), { added: 0 });
  assert.equal(added.length, 0);
});

test("the message counts the files imported and left out, once", () => {
  const said = [];
  let same = true;
  const gone = importBatch(() => same, (text) => said.push(text));
  gone.expect(5); gone.took(); gone.took();
  assert.equal(gone(), false);
  same = false;
  assert.equal(gone(true), true);
  assert.deepEqual(said, [], "quiet: nothing was waiting");
  assert.equal(gone(), true);
  gone(); gone.leave();
  assert.deepEqual(said, ["Another project was opened (files imported: 2, left out: 3)."]);
  const one = importBatch(() => false, (text) => said.push(text));
  one.leave();
  assert.equal(said.length, 1, "a single file closed by the question says nothing");
  one();
  assert.equal(said[1], "Another project was opened: what was still waiting to be imported was left out.");
});

test("files dropped together: the one being read when another project is shown adds nothing and is not counted as imported", async () => {
  const a = await app();
  const point = (n) => JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[-130 - n / 100, 56], [-130, 56.01]] } }] });
  const read = [];
  const file = (n) => { const f = new File([point(n)], `syn${n}.geojson`), text = f.text.bind(f); f.text = () => { read.push(n); if (n === 2) a.state.moved = 1; return text(); }; return f; };
  await a.drop([file(1), file(2), file(3)]);
  assert.deepEqual(read, [1, 2], "the third is never read");
  assert.equal(a.state.mapLayers.length, 1);
  assert.deepEqual(a.state.said, ["Another project was opened (files imported: 1, left out: 2)."]);
});

test("a GOCAD Voxet whose values are being read when another project is shown adds no block model", async () => {
  const a = await app();
  const header = (n) => ["GOCAD Voxet 1", "HEADER {", `name:syn${n}`, "}", "AXIS_O 500000 6200000 900", "AXIS_U 30 0 0", "AXIS_V 0 10 0", "AXIS_W 0 0 20", "AXIS_MIN 0 0 0", "AXIS_MAX 1 1 1", "AXIS_N 3 2 2",
    "PROPERTY 1 Density", `PROP_FILE 1 syn${n}_Density@@`, "PROP_ESIZE 1 4", "PROP_ETYPE 1 IEEE", "PROP_NO_DATA_VALUE 1 -99999", "PROP_UNIT 1 g/cc", "END"].join("\n");
  const values = new DataView(new ArrayBuffer(48));
  for (let i = 0; i < 12; i++) values.setFloat32(i * 4, 2 + i / 10);
  const side = (n) => { const f = new File([values.buffer], `syn${n}_Density@@`), read = f.arrayBuffer.bind(f); f.arrayBuffer = () => { if (n === 2) a.state.moved = 1; return read(); }; return f; };
  await a.drop([new File([header(1)], "syn1.vo"), side(1), new File([header(2)], "syn2.vo"), side(2)]);
  assert.equal(a.state.voxelModels.length, 1);
  assert.deepEqual(a.state.said, ["Another project was opened (files imported: 1, left out: 1)."]);
});

// #5487 — a dropped .dxf / .str / .pl read while another project is shown is added to its own project: nothing was left out, unless more was waiting
const dxf = (n) => ["0", "SECTION", "2", "ENTITIES", "0", "LWPOLYLINE", "8", `fence${n}`, "90", "3", "70", "1", "10", "500050", "20", "6200050", "10", "500300", "20", "6200050", "10", "500300", "20", "6200250", "0", "ENDSEC", "0", "EOF"].join("\n");
const dxfFile = (a, n, move) => { const f = new File([dxf(n)], `syn${n}.dxf`), read = f.arrayBuffer.bind(f); if (move) f.arrayBuffer = () => { a.state.moved = 1; return read(); }; return f; };

test("a single .dxf dropped, another project shown while it is read: not said to be left out", async () => {
  const a = await app();
  await a.drop([dxfFile(a, 1, true)]);
  assert.deepEqual(a.state.said, []);
});

test("two .dxf dropped, another project shown during the last: not said; during the first: the second is said left out", async () => {
  const a = await app();
  await a.drop([dxfFile(a, 1), dxfFile(a, 2, true)]);
  assert.deepEqual(a.state.said, []);
  const b = await app();
  await b.drop([dxfFile(b, 1, true), dxfFile(b, 2)]);
  assert.deepEqual(b.state.said, ["Another project was opened (files imported: 1, left out: 1)."]);
});

test("a .dxf dropped with a file read later: that one is said left out", async () => {
  const a = await app();
  await a.drop([dxfFile(a, 1, true), new File(["hole_id,from,to\nH1,0,1\n"], "syn.csv")]);
  assert.deepEqual(a.state.said, ["Another project was opened (files imported: 1, left out: 1)."]);
});
