// TASKS.csv #6101 — a project of 222,000 assays opens in 2 s in view and had not opened after 7 minutes in a minimized window: each of the open's 75 pauses was a setTimeout(0), and Chromium holds a hidden
// window's timers to about one a second (one a minute after five minutes). budgetPause now waits with nextTask unless told otherwise, as a save does (#6086): as often as before, and the same rows.
import test from "node:test";
import assert from "node:assert/strict";
import { budgetPause, compactTable, expandTable, expandTableSliced } from "../src/lib/compactTable.js";
import { emptyFields, expandPayloadSliced, fieldsFromPayload, payloadFromFields } from "../src/lib/projectFields.js";
import "../src/lib/rowTableBuild.js";

const EL = ["Au", "Ag", "As", "Ba", "Bi", "Ca", "Cd", "Co", "Cu", "Fe"];
const rows = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: `H${(i / 40) | 0}`, from: i % 40, to: (i % 40) + 1, sample_id: `S${i}`, values: Object.fromEntries(EL.map((e, k) => [e, ((i * 7 + k * 13) % 1000) / 100])), qualifiers: i % 3 ? { Au: "<" } : undefined, source: "assay" }));
const payload = (n) => { const base = structuredClone(emptyFields()); return JSON.parse(JSON.stringify(payloadFromFields({ ...base, assays: rows(n), surfaceSamples: rows(3000), layers: { ...base.layers, litho: rows(n / 4).map(({ values: _v, ...r }) => ({ ...r, value: "BIF" })) }, customLayers: [{ id: "g", name: "gamma", rows: rows(4000) }] }))); };

async function watched(f) {
  const timer = globalThis.setTimeout, Channel = globalThis.MessageChannel, seen = { timers: 0, messages: 0 };
  globalThis.setTimeout = (g, ms, ...a) => { if (!ms) seen.timers++; return timer(g, ms, ...a); };
  globalThis.MessageChannel = class extends Channel { constructor() { super(); seen.messages++; } };
  try { seen.out = await f(); } finally { globalThis.setTimeout = timer; globalThis.MessageChannel = Channel; }
  return seen;
}

test("no pause of an open is a timer, and it pauses", async () => {
  const data = payload(60000); assert.ok(data.assays.__compactTable && data.layers.litho.__compactTable, "saved as tables");
  const seen = await watched(() => expandPayloadSliced(data));
  assert.equal(seen.timers, 0, `${seen.timers} timer pauses`);
  assert.ok(seen.messages > 3, `${seen.messages} pauses`);
  assert.deepEqual(fieldsFromPayload(seen.out).assays[59999], fieldsFromPayload(data).assays[59999]);
});

test("budgetPause: only once the budget is spent, a message by default, and the wait it is given", async () => {
  const held = budgetPause(1000); assert.equal((await watched(async () => { for (let i = 0; i < 50; i++) await held(); })).messages, 0, "nothing spent yet");
  const each = budgetPause(0), seen = await watched(async () => { for (let i = 0; i < 5; i++) await each(); });
  assert.deepEqual([seen.timers, seen.messages], [0, 5]);
  let own = 0; const given = budgetPause(0, async () => { own++; }); const mine = await watched(async () => { for (let i = 0; i < 5; i++) await given(); });
  assert.deepEqual([own, mine.timers, mine.messages], [5, 0, 0]);
});

test("other work gets its turn while a table opens, and the rows are expandTable's", async () => {
  const table = JSON.parse(JSON.stringify(compactTable(rows(60000)))); let turns = 0, on = true;
  const beat = () => { if (!on) return; turns++; setImmediate(beat); }; setImmediate(beat);
  const out = await expandTableSliced(table); on = false;
  assert.ok(turns > 3, `${turns} turns`); assert.deepEqual(out.slice(0, 3000), expandTable(table).slice(0, 3000)); assert.equal(out.length, 60000);
});
