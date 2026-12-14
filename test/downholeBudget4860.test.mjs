// TASKS.csv #4860 (Codex audit 23, GS-213) — the downhole variogram keeps whole holes up to a pair budget (20 million), but the first hole was
// kept whatever its size: one 10,000-composite hole (49,995,000 pairs) went into the pair loop whole and was called subsampled. A hole over the
// budget left is now cut into consecutive runs (down the hole) whose pairs fit it: every short lag is kept bar a few at each cut, the run says
// so (holesSplit, pairsLeftOut), and a run that left nothing out is not called subsampled. Synthetic composites.
import test from "node:test";
import assert from "node:assert/strict";
import { downholeGroups, experimentalVariogram } from "../src/lib/variogram.js";

const hole = (id, n, x = 0) => Array.from({ length: n }, (_, k) => ({ hole_id: id, x, y: 0, z: -2 * k - 1, from: 2 * k, to: 2 * k + 2, value: Math.sin(k / 5) }));
const pairs = (gs) => gs.reduce((s, g) => s + (g.length * (g.length - 1)) / 2, 0);

test("one 10,000-composite hole is cut into runs that fit the budget", () => {
  const g = downholeGroups(hole("DH-1", 10000));
  assert.ok(pairs(g.groups) <= 20e6, String(pairs(g.groups)));
  assert.equal(g.subsampled, true);
  assert.equal(g.holesUsed, 1);
  assert.equal(g.holesTotal, 1);
  assert.equal(g.holesSplit, 1);
  assert.equal(g.groups.flat().length, 10000); // every composite is in a run
  assert.equal(g.pairsLeftOut, 49995000 - pairs(g.groups));
  for (const run of g.groups) for (let i = 1; i < run.length; i++) assert.ok(run[i].from > run[i - 1].from); // consecutive, down the hole
});

test("the runs keep the short lags: the 2 m lag loses only a pair at each cut", () => {
  const pts = hole("DH-1", 10000);
  const ev = experimentalVariogram(pts.slice().reverse(), { lagDistance: 2, nLags: 6, holeMode: "downhole" }); // order of the file: not down the hole
  const runs = downholeGroups(pts).groups.length;
  assert.equal(ev.bins[0].nPairs, 9999 - (runs - 1));
  assert.equal(ev.subsampled, true);
});

test("mixed lengths: short holes stay whole, the long one is cut, the budget holds", () => {
  const pts = [...hole("DH-1", 300, 0), ...hole("DH-2", 6000, 1e6), ...hole("DH-3", 200, 2e6)];
  const g = downholeGroups(pts, 5e6);
  assert.ok(pairs(g.groups) <= 5e6, String(pairs(g.groups)));
  assert.equal(g.holesSplit, 1);
  assert.equal(g.holesUsed, 3);
  assert.equal(g.groups.filter((x) => x[0].hole_id === "DH-1").length, 1);
  assert.equal(g.groups.filter((x) => x[0].hole_id === "DH-3").length, 1);
});

test("under the budget nothing is cut or left out (the control)", () => {
  const g = downholeGroups(hole("DH-1", 3000));
  assert.equal(g.subsampled, false);
  assert.equal(g.holesSplit, 0);
  assert.equal(g.pairsLeftOut, 0);
  assert.equal(g.groups.length, 1);
});
