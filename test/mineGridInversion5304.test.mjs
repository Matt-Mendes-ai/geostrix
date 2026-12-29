// TASKS.csv #5304 — a magnetic inversion does not run on a mine grid. The pane said so only inside the folded Earth's field card: pressing Invert listed every box to
// fill and not that. Now it stands at the top while Magnetics is chosen, and a run answers with it alone. Made-up surveys; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { wait } from "./helpers/twoTabStore.mjs";
import { pane, started, words } from "./helpers/inversionPane.mjs";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

const WHY = "This needs the project in NAD83 / UTM zone 9N, not on a mine grid.";
const top = (p) => p.v.root.findAll((n) => n.type === "div" && n.props["data-needs-crs"] != null).map(words);

test("on a mine grid the magnetic inversion says first that it needs the CRS; gravity does not", async () => {
  const p = await pane();
  p.v.s.setLocalGrid("Main"); await wait();
  p.v.s.setLocalGridTie(tieFromOrigin({ lx: 10000, ly: 20000, wx: 500000, wy: 6200000, rotationDeg: 24.3, scale: 1, epsg: 26909 })); await wait();
  await p.choose("mag.csv");
  assert.deepEqual(top(p), [WHY], "seen without opening a card");
  p.step().action.onClick(); await wait(300);
  assert.equal(p.said().trim(), WHY, "and not a list of boxes to fill for nothing"); assert.equal(started.length, 0);
  await p.choose("grav.csv"); assert.deepEqual(top(p), []);
  p.step().action.onClick(); await wait(300); assert.doesNotMatch(p.said(), /mine grid/); assert.match(p.said(), /Enter/);
});

test("in a CRS nothing is said", async () => {
  const p = await pane(); p.v.s.setEpsg(26909); await wait(); await p.choose("mag.csv");
  assert.deepEqual(top(p), []); p.step().action.onClick(); await wait(300); assert.doesNotMatch(p.said(), /mine grid/);
});
