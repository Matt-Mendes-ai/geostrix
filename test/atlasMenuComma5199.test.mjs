// TASKS.csv #5199 (audit GS-534) — a collar-field menu choice whose value holds a comma ('East, West') was written into the typed filter as
// 'Area=East,_West' and the list parser split it at the comma: zero holes for an exact value. A comma inside a menu value now travels as a
// full-width comma that both the term and the collar value are read with, so it is one value; typed terms are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { collarsMatchingList, collarsMatching, holesForFilter } from "../src/lib/holeFilter.js"; import { collarsWithPick, pickTerm } from "../src/lib/holePick.js";

const collars = [
  { hole_id: "H1", attrs: { Area: "East, West" } },
  { hole_id: "H2", attrs: { Area: "East" } },
  { hole_id: "H3", attrs: { Area: "West" } },
  { hole_id: "H4", attrs: { Area: "North" } },
];
const ids = (list) => list.map((c) => c.hole_id);

test("#5199 a menu value with a comma matches exactly its holes, in every reader of the filter", () => {
  const t = pickTerm("Area", "East, West");
  assert.ok(!t.includes(","), "no comma left for the parser to split on");
  assert.deepEqual(ids(collarsMatchingList(collars, t)), ["H1"]);
  assert.deepEqual(ids(collarsMatching(collars, t)), ["H1"]);
  assert.deepEqual(ids(holesForFilter(collars, t).holes), ["H1"]);
  assert.deepEqual(ids(collarsWithPick(collars, "Area=East, West")), ["H1"]);
});

test("#5199 commas, spaces and several literal choices alongside typed filters", () => {
  const a = pickTerm("Area", "East, West"), b = pickTerm("Area", "North");
  assert.deepEqual(ids(collarsMatchingList(collars, `${a},${b}`)).sort(), ["H1", "H4"], "two choices of one field are OR");
  assert.deepEqual(ids(collarsMatchingList(collars, `H1 ${a}`)), ["H1"], "a typed id beside the choice");
  assert.deepEqual(ids(collarsMatchingList(collars, "Area=East")), ["H2"], "a value some hole holds exactly matches exactly (#3278)");
  assert.deepEqual(ids(collarsMatchingList(collars, "Area=Eas")), [], "and a part of a word is nothing");
  assert.deepEqual(ids(collarsMatchingList(collars, "Area=West,Area=North")).sort(), ["H3", "H4"], "West is a whole value of H3: exact");
  assert.equal(pickTerm("Hole type", "Reverse circulation (RC)"), "Hole_type=Reverse_circulation_(RC)");
});
