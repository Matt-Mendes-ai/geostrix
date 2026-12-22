// TASKS.csv #5386 (Codex audit 2, A2-009) — choosing 'A B' from a hole menu also took the holes whose value is 'A_B' (both were written
// 'Area=A_B'), the same for an ASCII and a full-width comma. A menu's pick is now matched exactly; typed text reads as before. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collarsMatching, collarsMatchingList, holesForFilter, collarAttrChoices } from "../src/lib/holeFilter.js"; import { collarsWithPick, pickTerm } from "../src/lib/holePick.js";

const VALUES = ["A B", "A_B", "A,B", "A，B", "C D", "A\\_B"];
const collars = VALUES.map((v, i) => ({ hole_id: `SYN-${i + 1}`, attrs: { Area: v } }));
const ids = (list) => list.map((c) => c.hole_id);
const values = collarAttrChoices(collars)[0].values;

test("#5386 a filter-box pick takes only the holes with that value", () => {
  VALUES.forEach((v, i) => {
    const term = pickTerm("Area", v, values);
    assert.doesNotMatch(term, /[\s,]/, "one term, nothing to split on");
    for (const got of [collarsMatching(collars, term), collarsMatchingList(collars, term), holesForFilter(collars, term).holes])
      assert.deepEqual(ids(got), [`SYN-${i + 1}`], `${v} as ${term}`);
  });
});

test("#5386 two picks on one field take both, and only them", () => {
  const two = `${pickTerm("Area", "A B", values)} ${pickTerm("Area", "A,B", values)}`;
  assert.deepEqual(ids(holesForFilter(collars, two).holes), ["SYN-1", "SYN-3"]);
});

test("#5386 a value with no twin is written as before, and typed or saved text reads as before", () => {
  assert.equal(pickTerm("Area", "C D", values), "Area=C_D");
  assert.equal(pickTerm("hole type", "Core, HQ", ["Core, HQ", "RC"]), "hole_type=Core，_HQ");
  assert.deepEqual(ids(holesForFilter(collars, "Area=A_B").holes), ["SYN-1", "SYN-2"]);
  assert.deepEqual(ids(holesForFilter(collars, "area = a b").holes).length > 0, true);
});

test("#5386 a card's pick (the Evidence overlay) is taken exactly; the collar table's typed box as before", () => {
  VALUES.forEach((v, i) => assert.deepEqual(ids(collarsWithPick(collars, `Area=${v}`)), [`SYN-${i + 1}`], v));
  assert.deepEqual(ids(collarsWithPick(collars, "Area=A_B", true)), ["SYN-1", "SYN-2"]);
  assert.deepEqual(ids(collarsWithPick(collars, pickTerm("Area", "A_B", values), true)), ["SYN-2"], "a pick copied into the box");
  assert.deepEqual(ids(collarsWithPick([collars[1]], "Area=A B")), ["SYN-2"], "a saved pick whose value was since respelled still reads");
});

test("#5386 wired: both filter menus pass the field's values, the collar table says its box is typed", () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(src("modules/viewer/HoleFilterBar.jsx"), /pickTerm\(ch\.key, v, ch\.values\)/);
  assert.match(src("components/GenerateAtlasModal.jsx"), /pickTerm\(ch\.key, v, ch\.values\)/);
  assert.match(src("lib/collarTable.js"), /collarsWithPick\(sorted \|\| \[\], String\(filter\)\.trim\(\), true\)/);
});
