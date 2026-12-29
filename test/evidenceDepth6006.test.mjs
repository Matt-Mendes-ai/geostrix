// TASKS.csv #6006 — where a listed place's elevation comes from: every card read on its own, only the cards that back the place offer one, a choice when they disagree. Made-up cards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeDepth, chooseDepth, savedChoices, cardId, originOf, DEPTH_APART_M } from "../src/lib/evidenceDepth.js";
import { holeGradePoints, voxelColumnRL } from "../src/lib/evidenceSources.js";
import { recipeToSave } from "../src/lib/evidenceRecipe.js";

const grid = { x0: 0, yTop: 20, dx: 10, dy: 10, nx: 3, ny: 3 }, cell = { x: 10, y: 10 }, K = 4;
const grid9 = (v) => new Float32Array(9).fill(v);
const up = { shape: "increasing", low: 0, high: 10 }, down = { shape: "decreasing", low: 0, high: 10 };
// a grade card at the place (value 9: backs it), with one point under it at z
const gold = (z, v = 9, more = {}) => ({ id: "grade:Au", values: grid9(v), reach: 100, ...up, pts: [{ x: 10, y: 10, z, value: v, ...more }] });
const model = (id, z, v = 9, how = "max", block = 10, ends = up) => ({ id, values: grid9(v), ...ends, col: { z: grid9(z), value: grid9(v), block: grid9(block), how, name: id } });
const soils = (v = 9) => ({ id: "el:Cu", values: grid9(v), ...up });
const orders = (l) => l.length < 2 ? [l] : l.flatMap((x, i) => orders([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]));
const of = (cards, level, choices) => placeDepth(cell, cards, grid, level, choices);

test("cards that disagree: a range and no elevation, in any order of the cards", () => {
  for (const o of orders([gold(107), model("res", 101), model("chg", 1), soils()])) {
    const d = of(o);
    assert.deepEqual([d.state, d.z, d.lo, d.hi, d.backs], ["ask", null, 1, 107, 4]);
    assert.deepEqual(d.cards.filter((r) => r.at).map((r) => r.id), ["grade:Au", "res", "chg"], "equal favour: the higher first");
    assert.deepEqual(d.order.map((r) => r.id), o.map((c) => c.id), "the dots keep the cards' order");
  }
});

test("disagreeing starts over 25 m, or over the tallest block offered", () => {
  assert.equal(of([gold(100), model("m", 75)]).state, "agree"); assert.equal(of([gold(100), model("m", 74.9)]).state, "ask");
  assert.equal(of([gold(100), model("m", 50, 9, "max", 50)]).state, "agree"); assert.equal(of([gold(100), model("m", 49, 9, "max", 50)]).state, "ask");
  assert.equal(of([gold(100), model("m", 60), model("tall", 60, 1, "max", 200)]).state, "ask", "a card that does not back the place lends it no block height");
  assert.equal(DEPTH_APART_M, 25);
});

test("agreeing: the card that favours the place most, then the higher elevation, never the first card", () => {
  for (const o of orders([gold(100, 6), model("m", 90, 8), soils()])) { const d = of(o); assert.deepEqual([d.state, d.z, d.by.id], ["agree", 90, "m"]); }
  for (const o of orders([gold(100, 8), model("m", 90, 8)])) assert.equal(of(o).z, 100);
  for (const o of orders([model("b", 90), model("a", 90)])) assert.equal(of(o).by.id, "a");
});

test("only a card that backs the place offers an elevation (fuzzy OR: 1 of 4), and each says why not", () => {
  const d = of([soils(), model("chg", 1, 4.8), model("res", 85, 9.8, "min", 10, down), { ...gold(110), values: grid9(NaN) }]);
  assert.deepEqual([d.state, d.z, d.backs], ["none", null, 1]);
  assert.deepEqual(d.cards.map((r) => r.why), ["", "high", "low", "none"]);
  assert.equal(of([model("chg", 1, 5)]).z, 1, "0.5 backs it"); assert.equal(of([model("rev", 1, 2, "min", 10, { shape: "increasing", low: 10, high: 0 })]).z, 1, "ends typed the other way round");
});

test("the Level's middle when no card gives an elevation; a block outside the Level is not offered", () => {
  const level = { zMin: 80, zMax: 120 };
  assert.deepEqual([of([soils()], level).state, of([soils()], level).z], ["level", 100]);
  assert.deepEqual([of([model("m", 60)], level).state, of([model("m", 90)], level).z], ["level", 90]);
  assert.equal(of([soils()], { zMin: 80, zMax: null }).state, "none");
});

const cards = [gold(107), model("res", 101), model("chg", 1), soils()];
test("a choice holds in any order of the cards, and goes when its card is gone, stops backing the place or moves away", () => {
  const D = chooseDepth([], [{ ...cell, z: 1 }], "chg", grid);
  for (const o of orders(cards)) { const d = of(o, null, D); assert.deepEqual([d.state, d.z, d.by.id], ["chosen", 1, "chg"]); }
  assert.equal(of(cards.filter((c) => c.id !== "chg").concat(model("low", 20)), null, D).state, "ask", "removed");
  assert.equal(of([gold(107), model("low", 20), model("chg", 1, 2)], null, D).state, "ask", "no longer backs it");
  assert.equal(of([gold(107), model("chg", 26)], null, D).state, "chosen", "within the limit"); assert.equal(of([gold(107), model("chg", 27)], null, D).state, "ask", "moved away");
  assert.equal(placeDepth({ x: 20, y: 10 }, cards, grid, null, D).state, "ask", "another place");
});

test("choosing again replaces the place's choice; the list is bounded and only sound records are read back", () => {
  let D = chooseDepth([], [{ ...cell, z: 1 }, { x: 20, y: 10, z: 2 }], "chg", grid); D = chooseDepth(D, [{ ...cell, z: 107 }], "grade:Au", grid);
  assert.deepEqual(D, [{ x: 20, y: 10, card: "chg", z: 2 }, { x: 10, y: 10, card: "grade:Au", z: 107 }]);
  assert.equal(chooseDepth(Array.from({ length: 80 }, (_, i) => ({ x: 1000 + i * 10, y: 0, card: "a", z: 1 })), [{ ...cell, z: 1 }], "b", grid).length, 50);
  assert.deepEqual(savedChoices([...D, null, { x: 1 }, { x: 1, y: 2, z: "3", card: "a" }, { x: 1, y: 2, z: 3 }]), D); assert.deepEqual(savedChoices(undefined), []);
});

test("one of several equal samples far apart is weak: offered, it makes no card disagree; all weak, still planned", () => {
  const same = { n: 4, lo: 60, hi: 110 }, weak = gold(110, 9, { same });
  let d = of([weak, model("m", 50)]); assert.deepEqual([d.state, d.z, d.by.id], ["agree", 50, "m"]); assert.deepEqual(d.cards.map((r) => r.weak), [true, false]);
  d = of([weak, soils()]); assert.deepEqual([d.state, d.z, d.by.weak], ["agree", 110, true]);
  assert.equal(of([gold(110, 9, { same: { n: 2, lo: 90, hi: 110 } })]).by.weak, false, "20 m apart is not weak");
  const c = of([weak, model("m", 50)], null, chooseDepth([], [{ ...cell, z: 110 }], "grade:Au", grid)); assert.deepEqual([c.state, c.z], ["chosen", 110]);
});

test("the samples of a 25 m square keep how many share the value and between which elevations, whatever the rows' order", () => {
  const traces = new Map([["H1", [{ x: 5, y: 5, z: 200, md: 0 }, { x: 5, y: 5, z: 0, md: 200 }]]]), row = (from, Au) => ({ hole_id: "H1", from, to: from + 2, values: { Au } });
  const rows = [row(20, 1), row(60, 3), row(100, 3), row(140, 3), row(180, 0.2)];
  for (const o of [rows, rows.slice().reverse()]) assert.deepEqual(holeGradePoints(o, "Au", "ppm", { Au: "ppm" }, traces).map((p) => [p.z, p.value, p.same]), [[139, 3, { n: 3, lo: 59, hi: 139 }]]);
  assert.equal(holeGradePoints(rows.slice(0, 2), "Au", "ppm", { Au: "ppm" }, traces)[0].same, undefined, "one sample: nothing to say");
});

test("a block column gives its block's height; a mean, the tallest", () => {
  const m = { cells: [{ x: 10, y: 10, z: 50, dx: 10, dy: 10, dz: 20, value: 5 }, { x: 10, y: 10, z: 80, dx: 10, dy: 10, dz: 40, value: 2 }] };
  assert.deepEqual(["max", "min", "mean"].map((how) => voxelColumnRL(grid, m, how).block[K]), [20, 40, 40]);
});

test("a card is known by its source and settings; the choices are saved only when there are some", () => {
  const l = { key: "grade:Au", field: "", value: "", lowest: false };
  assert.equal(cardId(l), cardId({ ...l, id: 7, shape: "decreasing", low: 3 })); assert.notEqual(cardId(l), cardId({ ...l, lowest: true })); assert.notEqual(cardId({ key: "vox" }), cardId({ key: "vox", zMin: 0 }));
  assert.equal("depths" in recipeToSave({ layers: [l], operator: "gamma" }), false);
  const p = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8");
  assert.match(p, /\.\.\.\(depths\.length \? \{ depths \} : \{\}\)/); assert.match(p, /setDepths\(savedChoices\(R\.depths\)\)/);
  assert.equal((p.match(/JSON\.stringify\(\{ \.\.\.recipe, depths: undefined \}\)/g) || []).length, 2, "a choice is not part of the score");
});

test("the origin handed over: #6001's record, with no model for a depth to be typed, and only the name for the Level's middle", () => {
  const place = { number: 1, count: 5, score: 0.8666666, backs: 4, of: 4 }, o = originOf({ modelId: "chg", name: "Chargeability", element: undefined, unit: "" }, place);
  assert.deepEqual({ ...o, date: "" }, { kind: "overlay", modelId: "chg", name: "Chargeability", number: 1, count: 5, date: "", score: 0.8667, backed: "4 of 4" }); assert.match(o.date, /^\d{4}-\d\d-\d\d$/);
  assert.equal("modelId" in originOf(null, place), false); assert.deepEqual([originOf({ name: "Level" }, place).name, originOf({ name: "Level" }, { ...place, score: 0.00012341 }).score], ["Level", 0.0001234]);
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"); assert.match(v, /<EvidenceOverlayPane .*onPlanTo=\{\(c\) => \{ setPlanTarget\(\{ x: c\.x, y: c\.y, z: c\.z, origin: c\.origin \}\)/, "handed to the new hole (#6001)");
});

test("a mean elevation of points further off is weak too, when their equal samples could move it by over 25 m", () => {
  const g = { x0: 0, yTop: 200, dx: 10, dy: 10, nx: 21, ny: 21 }, at = { x: 100, y: 0 }, one = (x, z, same) => ({ x, y: 100, z, value: 5, ...(same ? { same } : {}) });
  const card = (pts) => ({ id: "Au", values: new Float32Array(441).fill(9), shape: "increasing", low: 0, high: 10, reach: 150, pts });
  const lone = placeDepth(at, [card([one(100, 359, { n: 2, lo: 239, hi: 359 })])], g); assert.equal(lone.by.at.from, "mean"); assert.equal(lone.by.weak, true); assert.deepEqual(lone.by.at.same, { n: 2, lo: 239, hi: 359 });
  const many = placeDepth(at, [card([one(100, 300, { n: 2, lo: 280, hi: 300 }), one(90, 300), one(110, 300)])], g); assert.equal(many.by.at.from, "mean"); assert.equal(many.by.weak, false, "one tied point of three moves the mean by a few metres"); assert.ok(many.by.at.same.lo > 290);
  assert.equal(placeDepth(at, [card([one(100, 300), one(90, 200)])], g).by.at.same, undefined);
});

test("a column's least favourable block backs the place but gives no depth: the next card does, else the Level or none", () => {
  const g = { x0: 0, yTop: 20, dx: 10, dy: 10, nx: 3, ny: 3 }, at = { x: 10, y: 10 }, nine = (v) => new Float32Array(9).fill(v), high = { shape: "increasing", low: 0, high: 10 }, low = { shape: "decreasing", low: 0, high: 10 };
  const block = (how, ends, v, id = how) => ({ id, values: nine(v), ...ends, col: { z: nine(50), value: nine(v), block: nine(10), how, name: id } });
  for (const [how, ends, v] of [["max", low, 1], ["min", high, 9], ["max", { shape: "increasing", low: 10, high: 0 }, 1], ["min", { shape: "decreasing", low: 10, high: 0 }, 9]]) {
    const d = placeDepth(at, [block(how, ends, v)], g); assert.deepEqual([d.state, d.z, d.backs, d.cards[0].at, d.cards[0].why], ["none", null, 1, null, ""], how + " " + ends.shape);
    assert.equal(placeDepth(at, [block(how, ends, v)], g, { zMin: 0, zMax: 40 }).state, "level");
    const next = placeDepth(at, [block(how, ends, v), { ...block("max", high, 9, "other"), col: { ...block("max", high, 9).col, z: nine(300) } }], g); assert.deepEqual([next.state, next.z, next.by.id, next.backs], ["agree", 300, "other", 2]);
  }
  for (const [how, ends, v] of [["max", high, 9], ["min", low, 1], ["mean", low, 1], ["mean", high, 9]]) assert.equal(placeDepth(at, [block(how, ends, v)], g).z, 50, how + " " + ends.shape);
});
