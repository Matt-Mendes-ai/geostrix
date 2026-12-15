// TASKS.csv #4889 (Codex audit 26, GS-241) — a partly covered block lost its uncovered rock: a full solid with 1.2 t and no unestimated tonnes
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near, viaWorker } from "./helpers/stopeRef.mjs";

test("#4889 the uncovered part of a block is unestimated rock in the full solid", async () => {
  for (const r of [stopeOutlines({ cells: [block({ coverage: 0.6 })] }, opts), await viaWorker({ cells: [block({ coverage: 0.6 })] })]) {
    const [s] = r.levels[0].stopes;
    assert.ok(near(s.volume, 1));
    assert.ok(near(s.tonnes, 2), `tonnes ${s.tonnes}`);
    assert.ok(near(s.unestimatedTonnes, 0.8), `unestimated ${s.unestimatedTonnes}`);
    assert.ok(near(s.grade, 3), `grade ${s.grade}`);
    assert.ok(near(s.oreTonnes, 1.2));
  }
});

test("#4889 partial coverage with a missing interval: both are unestimated, and under half the slab is no ore column", () => {
  const two = stopeOutlines({ cells: [block(), block({ z: 1.5, coverage: 0.6 })] }, { ...opts, levelH: 2 });
  assert.ok(near(two.totals.tonnes, 4) && near(two.totals.unestimatedTonnes, 0.8) && near(two.totals.metalU, 16), JSON.stringify(two.totals));
  const half = stopeOutlines({ cells: [block(), block({ x: 1.5, z: 1.5 })] }, { ...opts, levelH: 2 });
  assert.ok(near(half.totals.tonnes, 8) && near(half.totals.unestimatedTonnes, 4), JSON.stringify(half.totals));
  assert.equal(stopeOutlines({ cells: [block({ coverage: 0.6 })] }, { ...opts, levelH: 2, zMax: 2 }).totals.stopes, 0, "0.6 of 2 m is under half");
});
