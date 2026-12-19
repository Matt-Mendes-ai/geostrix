// TASKS.csv #5239 — a folded pile in a stack: where a hole crosses an overturned limb or a fold repeat, a younger unit is logged under an
// older one. That contact is the interface between the two, the same surface as their normal contact, so it is a pick of the top of the
// OLDER unit above it. The raw-code path gave it to the top of the younger unit below (on a synthetic folded case: 14 of 78 picks, and
// a "Top of" the youngest unit built from nothing but such contacts); the Modelling-codes path dropped it. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codedRuns, topsForCode, withPileOrder, pileRank, runsUnderOlder, invertedTops } from "../src/lib/modellingCodes.js";

// youngest first
const PILE = ["AA", "BB", "CC"];
// DH-01 goes through an overturned limb: AA, BB, CC, then BB and AA again under it. DH-02 is upright.
const litho = [
  { hole_id: "DH-01", from: 0, to: 10, value: "AA" }, { hole_id: "DH-01", from: 10, to: 20, value: "BB" },
  { hole_id: "DH-01", from: 20, to: 30, value: "CC" }, { hole_id: "DH-01", from: 30, to: 40, value: "BB" },
  { hole_id: "DH-01", from: 40, to: 50, value: "AA" },
  { hole_id: "DH-02", from: 0, to: 12, value: "AA" }, { hole_id: "DH-02", from: 12, to: 25, value: "BB" }, { hole_id: "DH-02", from: 25, to: 60, value: "CC" },
];
const rank = pileRank(PILE);
const runs = codedRuns(litho, null, null);
const at = (list) => list.map((r) => `${r.hole_id}@${r.from}`).sort();

test("#5239 the pile rank: youngest first, a code outside the pile has none", () => {
  assert.equal(rank("AA"), 0); assert.equal(rank("CC"), 2); assert.equal(rank("ZZ"), null);
});

test("#5239 a unit's start under an older unit is not its top", () => {
  assert.deepEqual(at(runsUnderOlder(runs, "BB", rank)), ["DH-01@30"]);
  assert.deepEqual(at(runsUnderOlder(runs, "AA", rank)), ["DH-01@40"]);
  assert.deepEqual(at(runsUnderOlder(runs, "CC", rank)), []);
});

test("#5239 a younger unit under an older one is a pick of the OLDER unit's top (the same interface)", () => {
  assert.deepEqual(at(invertedTops(runs, "CC", rank)), ["DH-01@30"]); // BB under CC: the CC / BB interface, top of CC
  assert.deepEqual(at(invertedTops(runs, "BB", rank)), ["DH-01@40"]); // AA under BB: top of BB
  assert.deepEqual(at(invertedTops(runs, "AA", rank)), []); // the youngest unit has no inverted picks: its top is not in the logs
  // the picks of each top, normal and inverted together: none for the youngest, both limbs for the others
  const tops = (c) => at([...runs.filter((r) => r.code === c && r.above && !runsUnderOlder(runs, c, rank).includes(r)), ...invertedTops(runs, c, rank)]);
  assert.deepEqual(tops("AA"), []);
  assert.deepEqual(tops("BB"), ["DH-01@10", "DH-01@40", "DH-02@12"]);
  assert.deepEqual(tops("CC"), ["DH-01@20", "DH-01@30", "DH-02@25"]);
});

test("#5239 a code outside the pile, or one that is not a layer, gives no inverted pick", () => {
  const withDyke = [...litho.slice(0, 3), { hole_id: "DH-01", from: 30, to: 32, value: "DY" }, ...litho.slice(3).map((r) => (r.hole_id === "DH-01" && r.from === 30 ? { ...r, from: 32 } : r))];
  const r2 = codedRuns(withDyke, null, null);
  assert.deepEqual(at(invertedTops(r2, "CC", rank)), []); // a dyke under CC is no contact of the pile
  assert.deepEqual(at(invertedTops(runs, "CC", rank, { isLayer: (c) => c !== "BB" })), []);
});

test("#5239 Modelling codes: topsForCode still leaves the inverted start out; invertedTops gives it to the older code", () => {
  const mc = withPileOrder({ codes: [], assign: {} }, PILE);
  const { tops, skipped } = topsForCode(runs, "BB", mc, () => "stratigraphic");
  assert.deepEqual(at(tops), ["DH-01@10", "DH-02@12"]);
  assert.equal(skipped.olderAbove, 1);
  const order = (c) => mc.codes.find((x) => x.name === c)?.order ?? null;
  assert.deepEqual(at(invertedTops(runs, "CC", order)), ["DH-01@30"]);
});

test("#5239 both pick paths of a stack use them: the raw-code path with the stack's own pile, the Modelling-codes path with its order", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /stackPile/);
  assert.ok((src.match(/invertedTops\(/g) || []).length >= 2, "both branches add the inverted picks");
  assert.match(src, /runsUnderOlder\(/);
});
