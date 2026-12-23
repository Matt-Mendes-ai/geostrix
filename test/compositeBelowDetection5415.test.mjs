// TASKS.csv #5415 (Codex review 2, A2-023) — composite on import: where most assays were below detection the column was taken as text, the text
// over most of the length ('<0.1') became the composite and the measured grades were dropped without a word. Made-up holes and values.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCompositor } from "../src/lib/compositeOnRead.js";
import { parseTableText, parseTableChunks, compositeNote } from "../src/lib/tabular.js";
import { parseAssayValue, assayQualifier } from "../src/lib/geochem.js";

const run = (rows, lengthM = 3) => { const c = makeCompositor({ hole: "h", from: "a", to: "b", lengthM }); rows.forEach(([a, b, Au, h = "DH-1"]) => c.add({ h, a, b, Au })); return c.finish(); };
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-12, `${x} is not ${y}`);

test("a measured grade among '<' cells stays in the mean, whichever kind is the majority and in either order", () => {
  for (const order of [["<0.1", 4, "<0.1"], [4, "<0.1", "<0.1"], ["<0.1", "<0.1", 4]]) near(run(order.map((v, i) => [i, i + 1, v])).rows[0].Au, (0.05 + 4 + 0.05) / 3);
  for (const order of [[2, "<0.1", 4], ["<0.1", 2, 4], [2, 4, "<0.1"]]) near(run(order.map((v, i) => [i, i + 1, v])).rows[0].Au, (2 + 4 + 0.05) / 3);
});

test("unequal lengths, and an interval over two composites, are weighted by length", () => {
  const { rows, stats } = run([[0, 0.5, 6], [0.5, 4, "<0.2"], [4, 6, 1]]);
  near(rows[0].Au, (6 * 0.5 + 0.1 * 2.5) / 3); near(rows[1].Au, (0.1 * 1 + 1 * 2) / 3);
  assert.equal(stats.below, 1, "one cell, though it is in two composites");
});

test("a composite of '<' cells alone stays below detection: the import after it gives the same number and the flag", () => {
  const { rows } = run([[0, 1, "<0.1"], [1, 3, "<0.1"], [3, 4, "<0.1"], [4, 6, "<0.4"], [6, 7, 5]]);
  assert.equal(rows[0].Au, "<0.1");
  near(parseAssayValue(rows[1].Au), (0.05 * 1 + 0.2 * 2) / 3); assert.equal(assayQualifier(rows[1].Au), "<");
  assert.equal(rows[2].Au, 5);
});

test("'>' cells count at the limit, and a composite of them alone keeps the sign", () => {
  const { rows, stats } = run([[0, 1, ">100"], [1, 3, 40], [3, 6, "> 100"]]);
  near(rows[0].Au, (100 + 80) / 3); assert.equal(rows[1].Au, ">100"); assert.equal(stats.over, 2);
});

test("text columns stay text: codes, ids, and a few signed cells among words", () => {
  for (const [vals, want] of [[["BAS", "BAS", "AND"], "BAS"], [["S-001", "S-001", "S-002"], "S-001"], [["fine", "<2", "fine"], "fine"], [["<2 mm", "<2 mm", ">5 mm"], "<2 mm"]]) {
    const { rows, stats } = run(vals.map((v, i) => [i, i + 1, v]));
    assert.equal(rows.length, 1); assert.equal(rows[0].Au, want); assert.deepEqual(stats.numeric, []); assert.equal(stats.below, 0);
  }
});

test("a word in a numeric column is still left out, over its own length, and counted", () => {
  const { rows, stats } = run([[0, 1, "<0.1"], [1, 2, "lost"], [2, 3, 3]]);
  assert.deepEqual(rows.map((r) => [r.a, r.b, r.Au]), [[0, 1, "<0.1"], [1, 2, null], [2, 3, 3]]); // #4706: no grade over the lost metre
  assert.equal(stats.textInNumeric, 1);
});

test("both readers, and the result line", async () => {
  const csv = "Hole,From,To,Au,Lith\nDH-1,0,1,<0.1,BAS\nDH-1,1,2,4,BAS\nDH-1,2,3,<0.1,AND\nDH-2,0,3,>50,AND\n", opts = { composite: { hole: "Hole", from: "From", to: "To", lengthM: 3 } };
  const whole = parseTableText(csv, opts);
  const chunks = [csv.slice(0, 40), csv.slice(40)].map((s) => new TextEncoder().encode(s));
  const parts = await parseTableChunks((async function* () { yield* chunks; })(), opts);
  for (const o of [whole, parts]) {
    near(o.rows[0].Au, 4.1 / 3); assert.equal(o.rows[0].Lith, "BAS"); assert.equal(o.rows[1].Au, ">50");
    assert.match(compositeNote(o.composited), /2 below-detection value\(s\) counted at half the limit\. 1 over-limit value\(s\) counted at the limit\./);
  }
});
