// TASKS.csv #5011 (Codex audit 33, GS-358) — with headers x, y, Dip Quadrant, Dip Angle, Strike the guesser took Dip Quadrant for the dip AND
// for the quadrant, so every NE failed as a dip. An explicit dip-angle name wins, a quadrant / side / sense column is never the dip, and no
// column is taken twice. Both header orders. Synthetic headers.
import test from "node:test";
import assert from "node:assert/strict";
import { guessStructureColumns } from "../src/lib/mapStructures.js";

test("Dip Angle is the dip and Dip Quadrant the quadrant, in either order", () => {
  for (const h of [["x", "y", "Dip Quadrant", "Dip Angle", "Strike"], ["x", "y", "Dip Angle", "Dip Quadrant", "Strike"]]) {
    const c = guessStructureColumns(h);
    assert.equal(c.dip, "Dip Angle", h.join());
    assert.equal(c.dipQuad, "Dip Quadrant", h.join());
  }
});

test("a lone Dip Side column is never the dip; a plain Dip still is", () => {
  assert.equal(guessStructureColumns(["x", "y", "Dip Side", "Strike"]).dip, null);
  const c = guessStructureColumns(["x", "y", "Dip", "Dip Quadrant", "Strike"]);
  assert.equal(c.dip, "Dip"); assert.equal(c.dipQuad, "Dip Quadrant");
});
