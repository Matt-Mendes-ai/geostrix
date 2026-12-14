// TASKS.csv #4892 (Codex audit 26, GS-244) — a dipping stope was checked at its bottom and top rings only
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { groundGrid } from "../src/lib/stopeGround.js";
import { ceilingLookup } from "../src/lib/pitCeiling.js";
import { block, opts } from "./helpers/stopeRef.mjs";

const cells = [block({ z: 2, dz: 4 })];
const o = { ...opts, levelH: 4, dipDeg: 45, dipDirDeg: 90 };
const dip = (at) => (x) => (Math.abs(x - 0.5) < 0.6 ? at : 8); // low only between the rings

test("#4892 ground crossing between the rings shuts the column", () => {
  assert.equal(stopeOutlines({ cells }, { ...o, groundAt: dip(8) }).totals.stopes, 1);
  assert.equal(stopeOutlines({ cells }, { ...o, groundAt: dip(1) }).totals.stopes, 0);
  const g = groundGrid(cells, dip(1), undefined, { dipDeg: 45 });
  assert.equal(stopeOutlines({ cells }, { ...o, groundAt: ceilingLookup(g.values, g.frame) }).totals.stopes, 0);
});

test("#4892 and so does a pit crossing between them", () => {
  const pit = (x) => (Math.abs(x - 0.5) < 0.6 ? 1 : NaN);
  assert.equal(stopeOutlines({ cells }, { ...o, ceilingAt: () => NaN }).totals.stopes, 1);
  assert.equal(stopeOutlines({ cells }, { ...o, ceilingAt: pit }).totals.stopes, 0);
});
