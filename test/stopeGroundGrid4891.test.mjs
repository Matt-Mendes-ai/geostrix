// TASKS.csv #4891 (Codex audit 26, GS-243) — the sampled ground stopped inside the dilution skin, and what lay outside passed unchecked
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { groundGrid } from "../src/lib/stopeGround.js";
import { ceilingLookup } from "../src/lib/pitCeiling.js";
import { block, opts, near } from "./helpers/stopeRef.mjs";

const ground = (x) => (x > 3 ? 0 : 2);

test("#4891 sampled ground gives what direct ground gives with a 3 m skin", () => {
  const o = { ...opts, skin: 3 };
  const direct = stopeOutlines({ cells: [block()] }, { ...o, groundAt: ground });
  assert.equal(direct.totals.stopes && direct.levels[0].stopes[0].columns, 42);
  const g = groundGrid([block()], ground, undefined, { skin: 3 });
  const sampled = stopeOutlines({ cells: [block()] }, { ...o, groundAt: ceilingLookup(g.values, g.frame) });
  assert.equal(sampled.levels[0].stopes[0].columns, 42);
  assert.ok(near(sampled.totals.tonnes, direct.totals.tonnes));
});

test("#4891 a shallow dip reaches further than the model is high, and is covered too", () => {
  const cells = [block({ z: 2, dz: 4 })];
  const g = groundGrid(cells, () => 1, undefined, { dipDeg: 20 });
  assert.ok(g.frame.x0 <= 0.5 - 4 / Math.tan((20 * Math.PI) / 180), JSON.stringify(g.frame));
});

test("#4891 a grid over the budget is refused, not quietly cut to the model's footprint", () => {
  const g = groundGrid([block()], ground, 9, { skin: 3 });
  assert.ok(g?.tooLarge > 9, JSON.stringify(g));
});
