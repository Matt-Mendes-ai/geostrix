// TASKS.csv #5409 — "Reload from database" put a second copy of a custom layer beside the first every time. It replaces the rows of the layer
// the table made: same layer (so its colour, visibility and place stay), two imports from one table stay two, and an edited layer is asked about.
import test from "node:test";
import { sampleLithOnly } from "../src/lib/sampleLithOnly.js";
import assert from "node:assert/strict";
import { app, asked, asks, tables, cleanUp } from "./helpers/dbReloadHarness.mjs";
import { dbStamp } from "../src/lib/dbImports.js";
import { viewLayerWrite } from "../src/modules/viewer/customLayerSync.js";
import { compactCustomLayers, expandCustomLayers } from "../src/lib/compactTable.js";

test.after(cleanUp);

const HOLES = [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, length: 100 }, { hole_id: "SYN-2", x: 500100, y: 6200000, z: 1000, length: 100 }];
const start = () => ({ collars: HOLES.map((c) => ({ ...c })) });
const rock = () => [{ hole_id: "SYN-1", depth: 5, value: "A", note: "x" }, { hole_id: "SYN-2", depth: 9, value: "B", note: "y" }];
const map = (value) => ({ hole_id: "hole_id", depth: "depth", value });
const shape = (layers) => layers.map((l) => [l.id, l.name, l.rows.length, l.rows.map((r) => `${r.hole_id}:${r.value}`).join(",")]);
const elsewhere = { id: "custom_other", name: "Drawn by hand", rows: [] };

test("#5409 a reload replaces the layer's rows where it is: one layer, same id, same place in the list", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  a.state.customLayers = [...a.state.customLayers, elsewhere];
  const [id] = a.state.customLayers.map((l) => l.id);
  tables.pick_tbl = [...rock(), { hole_id: "SYN-1", depth: 20, value: "C", note: "z" }];
  asks.said.length = 0;
  await a.reload(); await a.reload();
  assert.deepEqual(a.state.customLayers.map((l) => l.id), [id, "custom_other"], a.state.notices.map((n) => n.text || n).join(" | "));
  assert.equal(a.state.customLayers[0].rows.length, 3, "the table's rows as they are now");
  assert.deepEqual(asks.said, [], "nothing to ask: nobody edited it");
});

test("#5409 two layers imported from one table stay two, and both are reloaded", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  await a.dialogImport(asked("pick_tbl", "custom", map("note"), {}));
  const before = shape(a.state.customLayers);
  assert.equal(before.length, 2);
  tables.pick_tbl = rock().map((r) => ({ ...r, value: `${r.value}2`, note: `${r.note}2` }));
  await a.reload();
  assert.deepEqual(a.state.customLayers.map((l) => [l.id, l.rows.map((r) => r.value).join(",")]), [[before[0][0], "A2,B2"], [before[1][0], "x2,y2"]]);
});

test("#5409 a layer removed and imported again is one layer after a reload", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  a.state.customLayers = [];
  await a.dialogImport(asked("pick_tbl", "custom", map("note"), {}));
  await a.reload();
  assert.equal(a.state.customLayers.length, 1, shape(a.state.customLayers).join(" | "));
  assert.equal(a.state.dbImports.length, 1);
});

test("#5409 a layer edited since the import is asked about, and kept when the answer is no", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  const rename = () => { a.state.customLayers = a.state.customLayers.map((l) => ({ ...l, rows: l.rows.map((r) => ({ ...r, hole_id: r.hole_id === "SYN-1" ? "SYN-1b" : r.hole_id })) })); };
  rename();
  asks.said.length = 0; asks.answer = false;
  await a.reload();
  assert.equal(asks.said.length, 1);
  assert.match(asks.said[0], /replace your edits\?/);
  assert.equal(a.state.customLayers.length, 1);
  assert.equal(a.state.customLayers[0].rows[0].hole_id, "SYN-1b", "kept");
  asks.answer = true;
  await a.reload();
  assert.equal(a.state.customLayers.length, 1);
  assert.equal(a.state.customLayers[0].rows[0].hole_id, "SYN-1", "replaced");
});

test("#5409 a layer from an import made before the tag is found by the name that import gave it", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  const [id] = a.state.customLayers.map((l) => l.id);
  const untag = () => { a.state.customLayers = a.state.customLayers.map(({ fromDb, ...l }) => l); a.state.dbImports = a.state.dbImports.map((r) => ({ ...r, choices: { ...r.choices, dbSlot: undefined } })); };
  untag();
  await a.reload(); await a.reload();
  assert.deepEqual(a.state.customLayers.map((l) => l.id), [id]);
});

test("#5409 a big log's channel layers (kept as tables) are replaced, with no question", async () => {
  tables.log_tbl = Array.from({ length: 25000 }, (_, i) => ({ hole_id: i % 2 ? "SYN-1" : "SYN-2", depth: (i % 12500) * 0.008, gamma_api: 40 + (i % 90), resistivity_ohmm: 900 + (i % 400) }));
  const a = await app(start());
  await a.dialogImport(asked("log_tbl", "custom", { hole_id: "hole_id", depth: "depth" }, { logBinM: 0 }));
  const before = a.state.customLayers.map((l) => [l.id, l.name, l.rows.length]);
  assert.equal(before.length, 2);
  asks.said.length = 0;
  await a.reload();
  assert.match(a.state.notices.map((n) => n.text || n).join(" | "), /25,000 row\(s\) pulled/);
  assert.deepEqual(a.state.customLayers.map((l) => [l.id, l.name, l.rows.length]), before);
  assert.deepEqual(asks.said, []);
});

test("#5409 the tag reaches the saved project: the view's write updates it, and a saved and opened layer is not taken for edited", () => {
  const rows = Array.from({ length: 3000 }, (_, i) => ({ hole_id: `SYN-${i % 3}`, depth: i * 0.1, value: i % 7 ? 40 + i / 3 : "A" }));
  const fromDb = { from: "custom|syn|public|t", slot: "s1", part: "", stamp: dbStamp(rows) };
  const stored = [{ id: "c1", name: "n", rows: [], fromDb: { ...fromDb, stamp: "old" } }];
  assert.deepEqual(viewLayerWrite((p) => p.map((l) => ({ ...l, rows, fromDb, group: {} })))(stored)[0].fromDb, fromDb);
  const opened = expandCustomLayers(JSON.parse(JSON.stringify(compactCustomLayers([{ id: "c1", name: "n", rows, fromDb }]))))[0];
  assert.equal(dbStamp(opened.rows), opened.fromDb.stamp);
});

test("#5729 a reload finds its layer in the list it writes, not in what the view shows", async () => {
  tables.pick_tbl = rock();
  const a = await app(start());
  await a.dialogImport(asked("pick_tbl", "custom", map("value"), {}));
  const [id] = a.state.customLayers.map((l) => l.id);
  a.state.viewLayers = [elsewhere]; // another project's list: made-up
  tables.pick_tbl = [...rock(), { hole_id: "SYN-1", depth: 20, value: "C", note: "z" }];
  await a.reload();
  assert.deepEqual(a.state.customLayers.map((l) => l.id), [id], "not added a second time");
  assert.equal(a.state.customLayers[0].rows.length, 3);
});

// a log with two channels makes two layers, the second one hidden
const twoChannels = () => Array.from({ length: 20 }, (_, i) => ({ hole_id: i % 2 ? "SYN-1" : "SYN-2", depth: i, gamma_api: 40 + i, resistivity_ohmm: 900 + i }));
const logImport = async () => {
  tables.log_tbl = twoChannels();
  const a = await app(start());
  await a.dialogImport(asked("log_tbl", "custom", { hole_id: "hole_id", depth: "depth" }, { logBinM: 0 }));
  assert.equal(a.state.customLayers.length, 2);
  return a;
};

test("#5729 a reload writes no visibility key for a layer it did not add", async () => {
  const a = await logImport();
  const ids = a.state.customLayers.map((l) => l.id);
  await a.reload();
  assert.deepEqual(a.state.customLayers.map((l) => l.id), ids);
  assert.deepEqual(Object.keys(a.state.customVisible).filter((k) => !ids.includes(k)), []);
});

test("#5729 a hidden layer the reload does add still starts hidden", async () => {
  const a = await logImport();
  const [first, second] = a.state.customLayers;
  a.state.customLayers = [first]; // the hidden one deleted
  await a.reload();
  assert.equal(a.state.customLayers.length, 2);
  const added = a.state.customLayers[1];
  assert.notEqual(added.id, second.id);
  assert.ok(sampleLithOnly.takeHiddenCustom(added.id) || a.state.customVisible[added.id] === false);
  assert.ok(!sampleLithOnly.takeHiddenCustom(first.id), "the shown one is not marked");
});

