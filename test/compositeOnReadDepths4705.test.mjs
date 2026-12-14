// TASKS.csv #4705 (Codex audit 11, GS-78) — on-read compositing read a blank or null From as 0 and invented an interval from the collar.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCompositor } from "../src/lib/compositeOnRead.js";
import { parseTableText, parseTableChunks, compositeNote } from "../src/lib/tabular.js";

const spec = { hole: "id", from: "from", to: "to", lengthM: 10 };
const BAD = [["", 10], [null, 10], ["   ", 10], [undefined, 10], [0, ""], [2, null], ["1.5 m", 10], [false, 10], [[], 10]];

test("#4705 a missing bound is skipped, counted and its hole named; 0 and '0' are depths", () => {
  const c = makeCompositor(spec);
  BAD.forEach(([from, to], i) => c.add({ id: `H${i}`, from, to, Au: 5 }));
  c.add({ id: "Z", from: 0, to: 10, Au: 1 });
  c.add({ id: "S", from: "0", to: " 10 ", Au: 2 });
  const { rows, stats } = c.finish();
  assert.deepEqual(rows.map((r) => [r.id, r.from, r.to, r.Au]), [["Z", 0, 10, 1], ["S", 0, 10, 2]]);
  assert.equal(stats.skipped, BAD.length);
  assert.equal(stats.rowsIn, 2);
  assert.match(compositeNote(stats), /9 row\(s\) with no hole, or no From \/ To .* were left out \(H0, H1, H2, H3, H4, \.\.\.\)\./);
});

test("#4705 both readers: a blank From is not 0", async () => {
  const csv = "id,from,to,Au\nH,,10,5\nH,   ,10,6\nK,0,10,7\n";
  const whole = parseTableText(csv, { composite: spec });
  const parts = await parseTableChunks([new TextEncoder().encode(csv)], { composite: spec });
  for (const o of [whole, parts]) {
    assert.deepEqual(o.rows.map((r) => [r.id, r.from, r.to, r.Au]), [["K", 0, 10, 7]]);
    assert.equal(o.composited.skipped, 2);
  }
});
