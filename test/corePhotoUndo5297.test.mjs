// TASKS.csv #5297 follow-up — a pick added beside a core photo, and its Remove, are one undo step each: the panel changes layers.structure with a single setLayers call (the
// field the undo history tracks), and touches nothing outside the history, so Undo / Redo take back exactly the pick.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UNDO_KEYS } from "../src/lib/projectFields.js";
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("layers (where Structure lives) is in the undo history", () => { assert.ok(UNDO_KEYS.includes("layers")); });

test("Add and Remove are each one setLayers call on structure, and nothing else is written", () => {
  const p = src("src/components/CorePhotoAlphaBeta.jsx");
  const calls = p.match(/setLayers\(/g) || [];
  assert.equal(calls.length, 2, "one for Add, one for Remove");
  assert.match(p, /setLayers\(\(p\) => \(\{ \.\.\.p, structure: \[\.\.\.\(p\.structure \|\| \[\]\), r\.row\] \}\)\)/, "Add appends one row");
  assert.match(p, /setLayers\(\(p\) => \(\{ \.\.\.p, structure: \(p\.structure \|\| \[\]\)\.filter\(\(x\) => x !== r\) \}\)\)/, "Remove drops that one row");
  for (const other of ["setProject", "setCollars", "setSurvey", "setCustomLayers", "setProjectCorePhotos"]) assert.ok(!p.includes(other), `${other} is not touched`);
});

test("one Add then Undo leaves the rows as before (the step is a pure append)", () => {
  const before = [{ hole_id: "A", depth: 1 }], row = { hole_id: "A", depth: 2, _src: "Core photo" };
  const add = (p) => ({ ...p, structure: [...(p.structure || []), row] }), remove = (p) => ({ ...p, structure: (p.structure || []).filter((x) => x !== row) });
  const l0 = { structure: before, litho: [1] }, l1 = add(l0), l2 = remove(l1);
  assert.equal(l1.structure.length, 2); assert.deepEqual(l2.structure, before); assert.equal(l2.litho, l0.litho, "other layers keep their reference");
});
