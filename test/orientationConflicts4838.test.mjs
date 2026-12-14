// TASKS.csv #4838 (Codex audit 22, GS-196) — two orientations at one spot were duplicates by position alone: 15° toward 090 and 75° toward 270
// counted as one repeat, and which survived depended on their order. Readings at one spot are now compared as planes (the angle between their
// poles, either way up, so a vertical plane toward 090 is the one toward 270): within 10° they are one reading, kept once; further apart they
// conflict, and all of them at that spot are left out and said, whatever the order. Made-up readings.
import test from "node:test";
import assert from "node:assert/strict";
import { checkStackInputs, anyFix } from "../src/lib/gempyInputCheck.js";
import { inputCheckNotice } from "../src/lib/gempyInputWords.js";

const pts = [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 5 }];
const at = (dip, azimuth, x = 50) => ({ x, y: 50, z: 2, dip, azimuth });
const run = (orientations) => checkStackInputs([{ label: "Unit A", points: pts, orientations }]);
const dips = (r) => r.specs[0].orientations.map((o) => [o.dip, o.azimuth]);

test("conflicting readings at one spot are left out together, in either order, and said", () => {
  for (const list of [[at(15, 90), at(75, 270)], [at(75, 270), at(15, 90)]]) {
    const r = run([...list, at(40, 180, 90)]);
    assert.deepEqual(dips(r), [[40, 180]], "the reading elsewhere is kept");
    assert.deepEqual(r.fixes.orientationConflicts, [{ label: "Unit A", n: 2 }]);
    assert.equal(r.fixes.orientationDupes, 0);
    assert.ok(anyFix(r.fixes));
    assert.match(String(inputCheckNotice(r.fixes).text ?? inputCheckNotice(r.fixes)), /2 clashing orientation\(s\) left out \(Unit A\)/);
  }
});

test("the same plane twice is one reading: near-identical, and a vertical plane named from either side", () => {
  const near = run([at(30, 45), at(32, 47)]);
  assert.deepEqual(dips(near), [[30, 45]]);
  assert.equal(near.fixes.orientationDupes, 1);
  assert.deepEqual(near.fixes.orientationConflicts, []);
  const vertical = run([at(90, 90), at(90, 270)]);
  assert.equal(vertical.specs[0].orientations.length, 1);
  assert.equal(vertical.fixes.orientationDupes, 1);
});

test("a surface whose only readings conflict gets the nearest other one, as one with none does", () => {
  const r = checkStackInputs([
    { label: "Unit A", points: pts, orientations: [at(15, 90), at(75, 270)] },
    { label: "Unit B", points: pts.map((p) => ({ ...p, z: p.z - 50 })), orientations: [{ x: 10, y: 10, z: -48, dip: 25, azimuth: 120 }] },
  ]);
  assert.deepEqual(r.specs[0].orientations.map((o) => [o.dip, o.azimuth, !!o.borrowed]), [[25, 120, true]]);
  assert.deepEqual(r.fixes.borrowed, [{ label: "Unit A" }]);
});
