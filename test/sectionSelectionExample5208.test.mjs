// TASKS.csv #5208 — the manual's section-selection figures are drawn from data (src/lib/sectionSelectionExample.js) and the counts in the caption come from
// the section window's own test (corridorRuns). Synthetic data: no real hole.
import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE, SIMPLIFIED, sectionOf, selection, simplifiedSelection } from "../src/lib/sectionSelectionExample.js";
import { corridorRuns } from "../src/lib/sectionCorridor.js";

test("the section is the one the app makes from a centre, an azimuth and a length", () => {
  const { a, b, azimuth } = sectionOf(EXAMPLE);
  assert.deepEqual([a.x, a.y, b.x, b.y, azimuth], [400, 500, 600, 500, 90]);
});

test("main example: four holes are on the section, three are not, and the deviated one is in by its trace though its collar is out", () => {
  const sel = selection(EXAMPLE), by = Object.fromEntries(sel.map((s) => [s.id, s]));
  assert.deepEqual(sel.filter((s) => s.inside).map((s) => s.id), ["H1", "H2", "H5", "H7"]);
  assert.deepEqual(sel.filter((s) => !s.inside).map((s) => s.id), ["H3", "H4", "H6"]);
  assert.equal(by.H5.collarInside, false);
  assert.deepEqual(by.H5.runs.map(([f, t]) => [+f.toFixed(1), +t.toFixed(1)]), [[140, 340]]);
  assert.equal(by.H1.offset, 10); assert.equal(by.H2.offset, -20); assert.equal(by.H3.offset, 30); assert.equal(by.H6.distance > 25, true);
});

test("the figure's numbers are the engine's: every hole's membership is the section window's rule (a piece of the trace crosses the buffer)", () => {
  const { a, b } = sectionOf(EXAMPLE);
  for (const h of EXAMPLE.holes) assert.equal(selection(EXAMPLE).find((s) => s.id === h.id).inside, corridorRuns(h.trace, a, b, EXAMPLE.buffer).runs.length > 0, h.id);
});

test("simplified example: six vertical holes, the plain distance rule, and it agrees with the engine for vertical holes", () => {
  const plain = simplifiedSelection(SIMPLIFIED), engine = selection(SIMPLIFIED);
  assert.equal(SIMPLIFIED.holes.length, 6);
  assert.ok(SIMPLIFIED.holes.every((h) => h.trace.length === 1));
  assert.deepEqual(plain.filter((s) => s.inside).map((s) => s.id), ["V1", "V2", "V5"]);
  assert.deepEqual(plain.map((s) => Math.abs(s.offset)), [10, 15, 30, 30, 5, 22]);
  // the plain rule is the perpendicular distance to the infinite line; the engine measures to the segment: they differ only past the ends, so the example keeps every hole alongside the line
  for (const p of plain) assert.equal(p.inside, engine.find((s) => s.id === p.id).inside, p.id);
});

test("the table and the drawing's trace pieces come from the engine: H5's run starts and ends where the trace meets the buffer's edges", async () => {
  const { selectionTable, planPoint } = await import("../src/lib/sectionSelectionExample.js");
  const rows = selectionTable(EXAMPLE), h5 = rows.find((r) => r.id === "H5");
  assert.deepEqual(h5.runs, [[140, 340]]);
  assert.equal(rows.filter((r) => r.inside).length, 4);
  assert.deepEqual(rows.find((r) => r.id === "H6").runs, []);
  const tr5 = EXAMPLE.holes.find((h) => h.id === "H5").trace, a = planPoint(tr5, 140), b = planPoint(tr5, 340);
  assert.ok(Math.abs(a.y - 525) < 1e-9 && Math.abs(b.y - 475) < 1e-9, `${a.y} ${b.y}`); // the buffer's edges, 25 m either side of N 500
});
