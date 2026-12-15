// TASKS.csv #5198 (audit GS-533) — with a layer that exists but holds no rows (a new project's empty litho), no:litho / no:lithology listed
// nothing and said the set was unknown: an empty layer was left out of the hole sets. Known layers are registered even when empty; a name that
// is no layer still gets its own warning.
import test from "node:test";
import assert from "node:assert/strict";
import { holesForFilter, holeSetsOf } from "../src/lib/holeFilter.js";

const collars = [{ hole_id: "A1", attrs: {} }, { hole_id: "A2", attrs: {} }];
const sets = holeSetsOf([], { litho: [], alt: [], sg: [] });
const f = (q) => holesForFilter(collars, q, { holeSets: sets });

test("#5198 no: on an empty layer lists every hole, by key or by label", () => {
  for (const q of ["no:litho", "no:lithology", "no:assays", "no:alt", "no:sg", "no:specific_gravity"]) {
    const r = f(q);
    assert.deepEqual(r.holes.map((c) => c.hole_id), ["A1", "A2"], q);
    assert.equal(r.hint, null, q);
  }
});

test("#5198 has: on an empty layer lists none, without calling the layer unknown", () => {
  for (const q of ["has:litho", "has:lithology", "has:assays"]) {
    const r = f(q);
    assert.deepEqual(r.holes, [], q);
    assert.equal(r.hint, null, q);
  }
});

test("#5198 a name that is no layer is still warned about, and a layer with rows still works", () => {
  assert.deepEqual(f("no:nothing").hint, { kind: "set", names: ["nothing"] });
  const s2 = holeSetsOf([{ hole_id: "A1" }], { litho: [{ hole_id: "A2", from: 0, to: 1 }], alt: [] });
  const r = holesForFilter(collars, "has:lithology", { holeSets: s2 });
  assert.deepEqual(r.holes.map((c) => c.hole_id), ["A2"]);
  assert.deepEqual(holesForFilter(collars, "no:litho", { holeSets: s2 }).holes.map((c) => c.hole_id), ["A1"]);
});
