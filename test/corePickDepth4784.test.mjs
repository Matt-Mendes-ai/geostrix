// TASKS.csv #4784 — the core orientation calculator saved a pick at any number: -5 m and 150 m both reached the Structure layer for a
// 100 m hole. The depth must be finite and not negative, and not past the collar's length when the length is known; a hole with no length
// is saved with a note that the end of hole was not checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickDepthCheck } from "../src/lib/coreCalcPick.js";

const hole = { hole_id: "DH-23-001", length: 100 };

test("inside the hole: zero, the last metre and the exact end are accepted", () => {
  for (const d of ["0", "99.5", "100", 100, "42"]) { const r = pickDepthCheck(d, hole); assert.equal(r.ok, true, `${d}`); assert.equal(r.error, null); assert.equal(r.note, null); }
  assert.equal(pickDepthCheck("99.5", hole).depth, 99.5);
});

test("outside the hole or not a number: refused, with the reason", () => {
  const neg = pickDepthCheck("-5", hole), past = pickDepthCheck("150", hole), hair = pickDepthCheck("100.01", hole);
  for (const r of [neg, past, hair]) assert.equal(r.ok, false);
  assert.match(neg.error, /Negative/);
  assert.match(past.error, /DH-23-001's end \(100 m\)/);
  assert.match(hair.error, /DH-23-001's end/);
  for (const d of ["", "abc", null, undefined, "Infinity"]) { const r = pickDepthCheck(d, hole); assert.equal(r.ok, false, `${d}`); assert.equal(r.error, null); }
});

test("a hole with no length: saved, and the note says the end was not checked", () => {
  for (const c of [{ hole_id: "DH-23-002" }, { hole_id: "DH-23-002", length: "" }, { hole_id: "DH-23-002", length: 0 }]) {
    const r = pickDepthCheck("250", c);
    assert.equal(r.ok, true);
    assert.match(r.note, /DH-23-002 has no length/);
  }
  assert.equal(pickDepthCheck("-1", { hole_id: "DH-23-002" }).ok, false);
});

test("the calculator saves only through the check and shows its reason", () => {
  const c = readFileSync(new URL("../src/components/CoreOrientationCalculator.jsx", import.meta.url), "utf8");
  assert.match(c, /const depthCheck = pickDepthCheck\(depth, collars\.find\(\(x\) => x\.hole_id === holeId\)\)/);
  assert.match(c, /const canSave = result && !result\.error && holeId && depthCheck\.ok;/);
  assert.match(c, /depth: depthCheck\.depth,/);
  assert.match(c, /\{holeId && \(depthCheck\.error \|\| depthCheck\.note\) && /);
});
