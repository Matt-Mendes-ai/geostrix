// TASKS.csv #1041 (review #1016) — the direct block-model CSV writer gives exactly the text blockModelRows + toExportCsv
// (Papa.unparse) gave, without an object per block.
import test from "node:test";
import assert from "node:assert/strict";
import { blockModelRows, blockModelCsvChunks, blockModelCsvTextSync, blockModelCsvText } from "../src/lib/blockModelExport.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { relativeTime, warmBest, timeMs } from "./helpers/loadRobust.mjs";

const old = (model, names) => toExportCsv(blockModelRows(model, names));

test("#1041 same text as before: every optional column, first-seen column order, quoting, formula cells, odd values", () => {
  const cells = [
    { x: 463000.12345, y: 6178000.9999, z: 1000.0005, dx: 3.3329999446868896, dy: 25, dz: 10, value: 1.5 }, // no optional fields
    { x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: 0.1 + 0.2, support: "Measured", supportIndex: 0.87654321 },
    { x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: NaN, nSamples: 8, nHoles: 3, coverage: 0.333333, support: 0.123456 },
    { x: -5.5, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: null, support: "Inferred, low" }, // a comma: quoted
    { x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: "=SUM(A1)", support: "say \"hi\"" }, // formula + quotes
    { x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: -0.004, support: " pad " },
    { x: 1e-7, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: 1e21, supportIndex: Infinity },
  ];
  const model = { name: "Au", params: { element: "Au", unit: "g/t" }, cells };
  assert.equal(blockModelCsvTextSync(model), old(model));
  assert.equal(blockModelCsvTextSync(model, "micromine"), old(model, "micromine"));
  const kv = { name: "kv", source: "kriging-variance", params: { element: "Cu", unit: "%" }, cells: cells.slice(0, 2) };
  assert.equal(blockModelCsvTextSync(kv), old(kv));
  assert.equal(blockModelCsvTextSync({ name: "e", cells: [] }), old({ name: "e", cells: [] }));
});

test("#1041 chunks join to the same text; the async version too", async () => {
  const cells = Array.from({ length: 1234 }, (_, i) => ({ x: i * 25.5, y: 6e6 + i, z: 900 - i * 0.25, dx: 25, dy: 25, dz: 5, value: (i % 17) / 3, nSamples: i % 9, nHoles: i % 4, support: ["Measured", "Indicated", "Inferred"][i % 3] }));
  const model = { name: "big", params: { element: "Cu", unit: "%" }, cells };
  const parts = [...blockModelCsvChunks(model, "datamine", 100)];
  assert.equal(parts.length, Math.ceil(1235 / 100));
  assert.equal(parts.join("\r\n"), old(model));
  assert.equal(await blockModelCsvText(model), old(model));
});

// A fixed budget (12 s) failed in full-suite runs, where the machine is shared: the guard is now a ratio to a plain line-per-cell writer run in the same process (test/helpers/loadRobust.mjs).
// Measured: the direct writer is x2.7-3.7 of that reference at 1M blocks (the same ratio idle and loaded); the object-per-block + Papa route of review #1016 is x8.8 (15 s here, 33 s when it was found). The limit sits between.
const referenceWriter = (cells) => { const out = new Array(cells.length); for (let i = 0; i < cells.length; i++) { const c = cells[i]; out[i] = `${c.x},${c.y},${c.z},${c.dx},${c.dy},${c.dz},${c.value},${c.nSamples},${c.nHoles}`; } return out.join("\r\n").length; };
test("#1041 1M blocks write in seconds, not half a minute (a ratio to a plain writer, not a wall-clock budget)", () => {
  const n = 1000000, cells = new Array(n);
  for (let i = 0; i < n; i++) cells[i] = { x: 460000 + (i % 100) * 10, y: 6170000 + ((i / 100) | 0) % 100 * 10, z: 1000 - ((i / 10000) | 0) * 5, dx: 10, dy: 10, dz: 5, value: (i % 997) / 100, nSamples: 6, nHoles: 2 };
  const ref = cells.slice(0, 200000);
  let text;
  const r = relativeTime({ limit: 6, attempts: 3, ref: () => 5 * warmBest(() => referenceWriter(ref)), op: () => timeMs(() => { text = blockModelCsvTextSync({ name: "1M", params: { element: "Au", unit: "ppm" }, cells }); }) });
  assert.ok(r.ok, r.text); // was ~33 s (review #1016) on the old route, about 2-4 s idle here
  assert.equal(text.split("\r\n").length, n + 1);
});

test("loadRobust: the ratio is the same when everything is slower, and it still catches a regression", () => {
  const work = (k) => { let a = 0; for (let i = 0; i < k * 1000000; i++) a += Math.sqrt(i); return a; };
  const ref = () => warmBest(() => work(1), 3);
  assert.equal(relativeTime({ limit: 5, attempts: 3, ref, op: () => timeMs(() => work(2)) }).ok, true, "twice the reference work passes a x5 limit");
  const slow = relativeTime({ limit: 5, attempts: 2, ref, op: () => timeMs(() => work(30)) });
  assert.equal(slow.ok, false, "thirty times the reference work fails it: " + slow.text);
  assert.equal(slow.tries, 2, "and was tried again before it failed");
});
