// TASKS.csv #5641 — replaced tables under the row threshold are held to a byte limit; the current data and the latest steps stay. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { capUndoTables, tableBytes, TABLE_BYTES, BIG_ROWS } from "../src/lib/undoTableCap.js";

const ELEMENTS = ["Au", "Ag", "Cu", "Pb", "Zn", "As", "Sb", "Bi", "Mo", "Fe", "S", "Co", "Ni", "Cd", "Te"];
const table = (n = BIG_ROWS - 1) => { const out = new Array(n); for (let i = 0; i < n; i++) out[i] = { hole_id: "H1", from: i, to: i + 1, values: Object.fromEntries(ELEMENTS.map((e) => [e, i])) }; return out; };
const held = (steps) => new Set(steps.map((s) => s.assays));

test("five re-imports of a 15-element table no longer all stay", () => {
  const T = [0, 1, 2, 3, 4].map(() => table()), now = table();
  const r = capUndoTables(T.map((a, i) => ({ assays: a, step: i })), [{ assays: now }]);
  assert.ok(tableBytes(T[0]) > 1.5e7 && tableBytes(T[0]) < 2.5e7, `${tableBytes(T[0])}`);
  assert.ok([...held(r.steps)].reduce((s, t) => s + tableBytes(t), 0) <= TABLE_BYTES);
  assert.equal(r.steps[4].assays, T[4]); assert.equal(r.steps[3].assays, T[3]);
  assert.equal(r.steps[0].assays, T[3], "an older step takes the next kept table");
  assert.equal(r.steps[0].step, 0);
});

test("the latest two steps stay however big", () => {
  const T = [table(), table()], r = capUndoTables(T.map((a) => ({ assays: a })), [{ assays: table() }], { bytes: 1 });
  assert.deepEqual(r.steps.map((s) => s.assays), T);
});

test("edited cells share their rows, so those steps are all kept", () => {
  let a = table(); const steps = [];
  for (let k = 0; k < 20; k++) { steps.push({ assays: a }); a = a.slice(); a[k * 7] = { ...a[k * 7], from: -1 }; }
  assert.equal(capUndoTables(steps, [{ assays: a }]).steps, steps);
  const cut = a.slice(); cut.splice(500, 1); // a row removed: the rest still shared
  assert.ok(tableBytes(a, cut) < 2e6, `${tableBytes(a, cut)}`);
});

test("replaced custom layers over the limit leave, and the count left is said", () => {
  const L = [0, 1, 2, 3, 4].map((i) => ({ id: `l${i}`, name: `L${i}`, rows: table() }));
  const r = capUndoTables(L.map((_, i) => ({ customLayers: L.slice(i) })), [{ customLayers: [] }]);
  assert.ok(r.layers.length >= 2);
  assert.ok(r.keep >= 0 && r.keep <= 3);
});
