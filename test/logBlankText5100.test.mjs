// TASKS.csv #5100 (audit GS-446) — a cell of spaces is no depth and no reading.
import { test } from "node:test";
import assert from "node:assert/strict";
import { logChannelRows, isNum } from "../src/lib/downholeLogChannels.js";

test("#5100 whitespace is missing; 0 stays", () => {
  const rows = [{ h: "A", d: "   ", g: "5" }, { h: "A", d: "2", g: "  " }, { h: "A", d: "0", g: 0 }, { h: "A", d: 3, g: "0" }];
  const r = logChannelRows(rows, { hole_id: "h", depth: "d" }, "g");
  assert.deepEqual(r.rows.map((x) => [x.depth, x.value]), [[0, 0], [3, 0]]);
  assert.equal(r.skipped, 2);
  assert.equal(isNum("\t"), false);
});
