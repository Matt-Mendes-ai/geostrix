// TASKS.csv #4888 (Codex audit 26, GS-240) — on mixed block sizes every block weighed the median cell: 8 t and 40 g came out 6 t and 30 g
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near, viaWorker } from "./helpers/stopeRef.mjs";

const mixed = { cells: [block({ x: 0.5 }), block({ x: 1.5 }), block({ x: 3, dx: 2 })] }; // 0-1, 1-2, 2-4: contiguous

test("#4888 mass, metal and connectivity of a mixed-size footprint", async () => {
  for (const r of [stopeOutlines(mixed, opts), await viaWorker(mixed)]) {
    assert.equal(r.totals.stopes, 1);
    assert.ok(near(r.totals.tonnes, 8), `tonnes ${r.totals.tonnes}`);
    assert.ok(near(r.totals.metalU, 40), `metal ${r.totals.metalU}`);
    assert.ok(near(r.totals.oreTonnes, 8));
    assert.ok(near(r.levels[0].stopes[0].volume, 4));
  }
});

test("#4888 sub-blocks under a column add up to it: four quarter blocks beside one whole", () => {
  const cells = [block()];
  for (const x of [1.25, 1.75]) for (const y of [0.25, 0.75]) cells.push(block({ x, y, dx: 0.5, dy: 0.5 }));
  cells.push(block({ x: 2.5 }), block({ x: 3.5 }));
  const r = stopeOutlines({ cells }, opts);
  assert.equal(r.totals.stopes, 1);
  assert.ok(near(r.totals.tonnes, 8), `tonnes ${r.totals.tonnes}`);
  assert.ok(near(r.totals.metalU, 40), `metal ${r.totals.metalU}`);
});
