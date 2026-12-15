// TASKS.csv #5005 (Codex audit 33, GS-352) — a dip direction that is written but cannot be read (270W) fell back to the strike by the right-hand
// rule: strike 0 dip 40 "270W" became a plane dipping 090, the reverse of the note, with no unreadable bearing counted. A written but unread
// direction now skips the row as an unreadable bearing; a blank one still takes the strike; a compass quadrant in the direction column (SE)
// settles the side as a dip-quadrant column does. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const cols = { x: "x", y: "y", dip: "dip", dipDir: "dd", strike: "strike" };
const one = (dd, strike = "0") => parseStructureRows([{ x: "500100", y: "6100100", dip: "40", dd, strike }], cols);

test("270W is not replaced by the strike's 090", () => {
  const r = one("270W");
  assert.equal(r.rows.length, 0);
  assert.equal(r.skipWhy.bearingUnread, 1);
  assert.equal(r.derivedFromStrike, 0);
});

test("a blank direction takes the strike; a numeric 270 is 270; a quadrant W picks the west side of the strike", () => {
  assert.equal(one("").rows[0].dipDir, 90);
  assert.equal(one("").derivedFromStrike, 1);
  assert.equal(one("270").rows[0].dipDir, 270);
  const q = one("W");
  assert.equal(q.rows[0].dipDir, 270);
  assert.equal(q.fromQuadrant, 1);
});
