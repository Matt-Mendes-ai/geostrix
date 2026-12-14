// TASKS.csv #4895 (Codex audit 26, GS-247) — on 4 x 1 m columns the width and the skin both counted in the 1 m side
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near } from "./helpers/stopeRef.mjs";

const wide = (y) => block({ x: 2, y, dx: 4 });

test("#4895 a 4 x 2 m patch survives a 2 m minimum width", () => {
  const r = stopeOutlines({ cells: [wide(0.5), wide(1.5)] }, { ...opts, minWidth: 2 });
  assert.equal(r.totals.stopes, 1);
  assert.ok(near(r.totals.tonnes, 16), `tonnes ${r.totals.tonnes}`);
  assert.deepEqual(r.widthM, [4, 2]);
});

test("#4895 a 1 m skin grows the 1 m side only", () => {
  const r = stopeOutlines({ cells: [wide(0.5)] }, { ...opts, skin: 1 });
  const [s] = r.levels[0].stopes, xs = s.outline.map((p) => p[0]), ys = s.outline.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [0, 4, -1, 2]);
  assert.ok(near(r.totals.tonnes, 24));
  assert.deepEqual(r.skinM, [0, 1]);
  assert.equal(r.skinCols, 1);
});
