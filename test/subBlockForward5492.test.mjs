// TASKS.csv #5492 — what the panel says of an inversion's engine report (the engine's own tests: python-sidecar/tests/test_potential.py).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { modelLostShares } from "../src/lib/inversion.js";

const lost = (aboveGround, outside, overlapOrThin) => ({ lost: { aboveGround, outside, overlapOrThin } });

test("#5492 what of a block model is not modelled: each cause named only when it is one", () => {
  assert.deepEqual(modelLostShares(lost(0.31, 0, 0)), { aboveGround: 31 });
  assert.deepEqual(modelLostShares(lost(0, 0.5, 0.001)), { outside: 50 });
  assert.deepEqual(modelLostShares(lost(0.005, 0, 0.5)), { overlapOrThin: 50 });
  assert.deepEqual(modelLostShares(lost(0.2, 0.3, 0)), { aboveGround: 20, outside: 30 });
  assert.deepEqual(modelLostShares(lost(0.05, 0.04, 0)), {}, "under 10 % in all: nothing");
  assert.deepEqual(modelLostShares({ lost: null }), {});
  assert.deepEqual(modelLostShares(null), {});
  const s = fs.readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(s, /the rest is above the terrain or outside/);
});
