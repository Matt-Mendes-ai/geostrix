// TASKS.csv #4890 (Codex audit 26, GS-242) — a skin column with no block of its own was never inside a pit
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near } from "./helpers/stopeRef.mjs";

test("#4890 the skin's eastern strip is left out where the pit has taken it", () => {
  const r = stopeOutlines({ cells: [block()] }, { ...opts, skin: 1, ceilingAt: (x) => (x > 0.9 ? 0 : NaN) });
  assert.equal(r.levels[0].stopes[0].columns, 6);
  assert.ok(near(r.totals.tonnes, 12), `tonnes ${r.totals.tonnes}`);
  assert.equal(r.pit.skinShut, 3);
});

test("#4890 untouched ground above the model takes nothing, also with a pillar it stands clear of", () => {
  const r = stopeOutlines({ cells: [block()] }, { ...opts, skin: 1, ceilingAt: () => 10, pillar: 2 });
  assert.equal(r.levels[0].stopes[0].columns, 9);
});
