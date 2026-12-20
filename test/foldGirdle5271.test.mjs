// TASKS.csv #5271 — a strong bedding girdle alone is a fold. An open fold drilled mostly vertical repeats in few holes (4 of 24, under
// #5244's 20 %), so it got no 'Folded layers' note and no fold trend offer (#5251) although its bedding dips both ways about one axis.
// A girdle with enough steep beds on both limbs and the hinge between them filled is now enough; fault-tilted blocks (two clusters with
// no hinge), a gentle pile, a homocline, a coal pile with no bedding and a handful of outcrop beds are not. Synthetic attitudes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foldedLayers, strongGirdle } from "../src/lib/foldedLayers.js";

const D = Math.PI / 180;
let seed = 11;
const rnd = (a) => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * a;
// bedding of a cylindrical fold about a horizontal axis trending `trend`: limb dips from -maxDip to +maxDip across the fold, evenly
const fold = (n, maxDip, trend = 15, noise = 2) => Array.from({ length: n }, (_, i) => {
  const d = -maxDip + (2 * maxDip * i) / (n - 1) + rnd(noise);
  return { dip: Math.abs(d), dipDir: (trend + (d >= 0 ? 90 : 270) + rnd(noise) + 360) % 360 };
});
// fault blocks tilted one way and the other: two tight clusters, no hinge
const blocks = (n, t1, t2) => Array.from({ length: 2 * n }, (_, i) => ({ dip: (i % 2 ? t2 : t1) + rnd(4), dipDir: (i % 2 ? 270 : 90) + rnd(4) }));
const few = { holes: 24, repeating: 4 }; // 17 %: under #5244's share

test("#5271 an open fold's girdle is folded layers without the repeats", () => {
  const f = foldedLayers(few, fold(60, 60));
  assert.equal(f.folded, true);
  assert.equal(f.by, "girdle");
  assert.equal(foldedLayers({ holes: 24, repeating: 0 }, fold(60, 60)).by, "girdle");
  assert.equal(strongGirdle(fold(60, 60)), true);
  assert.equal(strongGirdle(fold(60, 40, 200)), true); // another trend, tighter limbs
});

test("#5271 repeats still read first: by dips, as before", () => {
  assert.equal(foldedLayers({ holes: 18, repeating: 7 }, fold(60, 60)).by, "dips");
});

test("#5271 not a fold: tilted blocks, a gentle pile, a homocline, no bedding, too few beds", () => {
  for (const [t1, t2] of [[25, 25], [20, 35], [40, 40], [18, 18]]) {
    assert.equal(strongGirdle(blocks(30, t1, t2)), false, `blocks ${t1}/${t2}`);
    assert.equal(foldedLayers(few, blocks(30, t1, t2)).folded, false, `blocks ${t1}/${t2}`);
  }
  assert.equal(foldedLayers(few, fold(80, 10)).folded, false); // gentle dips both ways
  assert.equal(foldedLayers(few, Array.from({ length: 56 }, () => ({ dip: 5, dipDir: 270 }))).folded, false); // the faulted case's 5 W
  assert.equal(foldedLayers(few, []).folded, false); // a coal pile with no bedding
  assert.equal(foldedLayers(few, fold(6, 60)).folded, false); // six outcrop beds
});

test("#5271 wiring: the stack says the girdle reading in its own words and passes the axis to the offer", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /fold\.by === "girdle"/);
  assert.match(src, /axis: fold\?\.axis \|\| null/);
});
