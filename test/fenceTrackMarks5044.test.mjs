// TASKS.csv #5044 / #5046 (Codex audit 35, GS-390 / GS-392) — each hole's intervals are bars and its point readings a line, whatever the
// other holes hold; a hole with one reading shows it, also at the bottom of the hole
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { numericTrackRows, trackMarks } from "../src/lib/fenceTrack.js";

const at = (d) => ({ x: 100, y: Math.max(0, Math.min(10, d)) * 10 }); // a vertical hole 10 m long
const opts = { base: 10, width: 20, fraction: (v) => v / 4 };

test("an interval in one hole stays a bar when another hole has a point reading", () => {
  const src = { kind: "layer", rows: [{ hole_id: "A", from: 1, to: 2, value: 4 }, { hole_id: "B", depth: 3, value: 2 }] };
  const t = numericTrackRows(src, ["A", "B"]);
  const a = trackMarks(t.byHole.A, at, opts), b = trackMarks(t.byHole.B, at, opts);
  assert.equal(a.bars.length, 1); assert.equal(a.line.length, 0); assert.equal(a.dots.length, 0);
  assert.deepEqual(a.bars[0].quad, [[90, 10], [90, 20], [70, 20], [70, 10]]);
  assert.equal(b.bars.length, 0); assert.equal(b.dots.length, 1);
});

test("both kinds in one hole", () => {
  const t = numericTrackRows({ kind: "layer", rows: [{ hole_id: "A", from: 0, to: 2, value: 4 }, { hole_id: "A", depth: 3, value: 2 }, { hole_id: "A", depth: 5, value: 4 }] }, ["A"]);
  const m = trackMarks(t.byHole.A, at, opts);
  assert.equal(m.bars.length, 1); assert.deepEqual(m.line, [[80, 30], [70, 50]]); assert.equal(m.dots.length, 0);
});

test("one reading has its marker, off the trace, at the bottom too", () => {
  for (const [depth, y] of [[0, 0], [5, 50], [10, 100]]) {
    const [dot] = trackMarks([{ at: depth, v: 4 }], at, opts).dots;
    assert.deepEqual([dot.x, dot.y], [70, y]); assert.equal(dot.row.v, 4);
  }
});

test("the diagram draws these marks", () => {
  const m = fs.readFileSync("src/components/FenceDiagramModal.jsx", "utf8");
  assert.match(m, /trackMarks\(/);
  assert.doesNotMatch(m, /track\.points/);
  assert.match(m, /<circle key=\{`d_/);
});
