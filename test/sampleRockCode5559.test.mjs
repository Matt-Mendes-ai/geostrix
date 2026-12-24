// TASKS.csv #5559 / #5564 — a sample's rock code goes by the metres of each code inside it, not by its longest single log row; and a short row inside
// a long one does not hide the long one from the samples further down.
import test from "node:test";
import assert from "node:assert/strict";
import { codeAt, codeIndex } from "../src/lib/sampleLithology.js";

const ix = (rows) => codeIndex(rows.map(([from, to, value]) => ({ hole_id: "H", from, to, value })));

test("splitting a row changes nothing: two rows of A cover more than one of B", () => {
  for (const rows of [[[0, 6, "A"], [6, 10, "B"]], [[0, 3, "A"], [3, 6, "A"], [6, 10, "B"]], [[0, 2, "A"], [2, 4, "A"], [4, 6, "A"], [6, 10, "B"]]]) assert.equal(codeAt(ix(rows), "H", 0, 10), "A");
  assert.equal(codeAt(ix([[0, 2, "A"], [2, 6, "B"], [6, 9, "A"], [9, 10, "B"]]), "H", 0, 10), "A", "apart is one code too: 5 m of A, 5 of B, the shallower");
});

test("rows of one code that overlap are counted once; a tie goes to the shallower", () => {
  assert.equal(codeAt(ix([[0, 4, "A"], [1, 4, "A"], [4, 10, "B"]]), "H", 0, 10), "B");
  assert.equal(codeAt(ix([[0, 5, "A"], [5, 10, "B"]]), "H", 0, 10), "A");
  assert.equal(codeAt(ix([[2, 4, "B"], [4, 8, "A"], [8, 10, "B"]]), "H", 0, 10), "B", "4 m each: B starts first");
});

test("short rows inside a long one: a sample further down still has the long one's code", () => {
  const index = ix([[0, 100, "A"], [5, 10, "B"], [15, 20, "C"]]);
  assert.equal(codeAt(index, "H", 50, 55), "A");
  assert.equal(codeAt(index, "H", 50, 50), "A");
  assert.equal(codeAt(index, "H", 7, 7), "A", "a point takes the shallower row holding it, as before");
  assert.equal(codeAt(index, "H", 100, 101), null);
});

test("point samples and boundaries as before", () => {
  const index = ix([[0, 5, "A"], [5, 10, "B"]]);
  assert.equal(codeAt(index, "H", 5, 5), "B");
  assert.equal(codeAt(index, "H", 10, 12), null);
  assert.equal(codeAt(index, "other", 0, 1), null);
});
