// TASKS.csv #5438 — Block model CSV export: up to 200,000 cells the text was one block of up to seconds. It pauses by elapsed time at every size now;
// the file is the same to the byte. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockModelCsvText, blockModelCsvTextSync } from "../src/lib/blockModelExport.js";
import { budgetPause, nextTask } from "../src/lib/compactTable.js";

const cells = Array.from({ length: 200001 }, (_, i) => ({ x: 463000.123 + (i % 100) * 10, y: 6e6 + (i % 7), z: 900 - (i % 50) * 5, dx: 10, dy: 10, dz: 5, value: i % 11 ? (i % 997) / 7 : null }));
const optional = (c, i) => ({ ...c, ...(i > 150 ? { nSamples: i % 9, nHoles: i % 4, support: ["Measured", "Inferred, low"][i % 2], supportIndex: (i % 13) / 13, coverage: (i % 5) / 5 } : {}), ...(i === 9000 ? { density: 2.71 } : {}), ...(i > 40000 ? { kv: i / 7e3, nearestSampleM: (i % 900) / 7, domain: i % 3 ? "East" : "=West" } : {}) });

test("#5438 the same bytes as the text written in one go, at 49,999 / 50,000 / 199,999 / 200,000 / 200,001 cells", async () => {
  for (const n of [0, 1, 999, 1000, 49999, 50000, 199999, 200000, 200001]) { const m = { name: "m", params: { element: "Cu", unit: "%" }, cells: cells.slice(0, n) }; assert.ok((await blockModelCsvText(m)) === blockModelCsvTextSync(m), `${n} cells`); }
});

test("#5438 and with the optional columns, first carried by a late cell, in both namings", async () => {
  const m = { name: "m", params: { element: "Cu", unit: "%" }, cells: cells.slice(0, 60000).map(optional) };
  for (const names of ["datamine", "micromine"]) assert.ok((await blockModelCsvText(m, names)) === blockModelCsvTextSync(m, names), names);
  assert.match((await blockModelCsvText(m)).split("\r\n")[0], /N_SAMPLES,.*DENSITY.*,DOMAIN$/);
});

test("#5438 a small model pauses too: asked at every part of the text and of the column scan, and the progress reaches the end", async () => {
  let asked = 0, waited = 0; const seen = [];
  await blockModelCsvText({ name: "m", params: { element: "Cu", unit: "%" }, cells: cells.slice(0, 20000) }, "datamine", (d, n) => seen.push([d, n]), () => (++asked % 2 ? null : Promise.resolve().then(() => { waited++; })));
  assert.ok(asked >= 24, `${asked}`); assert.equal(waited, Math.floor(asked / 2)); assert.deepEqual(seen.at(-1), [20000, 20000]);
});

test("#5438 nextTask is a task of its own (a timer due by then has run), and budgetPause waits for it only when the time is used", async () => {
  let ran = false; setImmediate(() => { ran = true; }); for (let i = 0; i < 5 && !ran; i++) await nextTask(); assert.equal(ran, true);
  let calls = 0; const next = () => { calls++; return Promise.resolve(); };
  assert.equal(budgetPause(1e6, next)(), null); await budgetPause(-1, next)(); assert.equal(calls, 1);
});
