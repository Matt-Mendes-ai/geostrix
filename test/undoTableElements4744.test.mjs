// TASKS.csv #4744 — when an older undo step's assay table is too big to keep and takes a later one, it takes that table's element definitions
// too: never Cu values under Au's. A re-import of the same elements in the same units keeps the step's own definitions (its thresholds).
import test from "node:test";
import assert from "node:assert/strict";
import { capUndoTables, BIG_ROWS } from "../src/lib/undoTableCap.js";

const makeTable = (length) => ({ __table: 1, length, keys: [], cols: {}, nested: null }); // the shape the cap reads (lib/rowTable.js)
const el = (symbol, unit = "ppm", more = {}) => ({ symbol, unit, ...more });
const snap = (assays, ...els) => ({ assays, assayElements: els, collars: [] });
const symbols = (s) => s.assayElements.map((e) => e.symbol);

for (const [kind, table] of [["row arrays", () => new Array(BIG_ROWS).fill(0)], ["compact tables", () => makeTable(BIG_ROWS)]]) {
  test(`${kind}: Au, Cu, Zn imports — every step's table goes with its definitions`, () => {
    const au = table(), cu = table(), zn = table();
    const now = snap(zn, el("Zn"));
    const one = capUndoTables([snap(au, el("Au"))], [snap(cu, el("Cu"))]);
    assert.deepEqual([one.steps[0].assays === au, symbols(one.steps[0])], [true, ["Au"]], "one replaced table is kept whole");
    const r = capUndoTables([snap(au, el("Au")), snap(cu, el("Cu"))], [now]);
    assert.equal(r.steps[0].assays, cu, "the next kept table, compact or not");
    assert.deepEqual(symbols(r.steps[0]), ["Cu"]);
    assert.deepEqual([r.steps[1].assays === cu, symbols(r.steps[1])], [true, ["Cu"]]);
  });
}

test("another unit takes the later definitions; the same elements in the same units keep the step's thresholds", () => {
  const A = new Array(BIG_ROWS).fill(0), B = new Array(BIG_ROWS).fill(1), C = new Array(BIG_ROWS).fill(2);
  const r = capUndoTables([snap(A, el("Au", "ppb")), snap(B, el("Au", "g/t"))], [snap(C, el("Au", "g/t"))]);
  assert.equal(r.steps[0].assayElements[0].unit, "g/t");
  const same = capUndoTables([snap(A, el("Au", "g/t", { thresholds: [1] })), snap(B, el("Au", "g/t", { thresholds: [2] }))], [snap(C, el("Au", "g/t"))]);
  assert.deepEqual(same.steps[0].assayElements[0].thresholds, [1]);
});

test("with no later step to take, the project's table and definitions come together", () => {
  const A = new Array(BIG_ROWS).fill(0), B = new Array(BIG_ROWS).fill(1);
  const r = capUndoTables([snap(A, el("Au"))], [snap(B, el("Cu"))], { keepAssays: 0 });
  assert.deepEqual([r.steps[0].assays === B, symbols(r.steps[0])], [true, ["Cu"]]);
});
