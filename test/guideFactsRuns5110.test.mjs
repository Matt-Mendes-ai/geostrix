// TASKS.csv #5110 (follow-up to #5085) — lib/guide/guideFacts.js built its per-hole runs with its own copy of the old merge, which joined rows of one unit
// across unlogged gaps. It now calls autoUnits' holeRuns, the one builder runsByHole uses (guideFacts keeps its single read of the rows, so it passes its
// per-hole lists rather than the rows). Its counts keep their meaning: a contact is two different units in a row, and a rock returns only after another
// unit, as the stack run's own repeat check counts it (stackOrderFromHoles.js stackRepeats). Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holeRuns, runsByHole } from "../src/lib/auto/autoUnits.js";
import { guideFacts, clearGuideFacts } from "../src/lib/guide/guideFacts.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const logs = (rows) => HOLES.flatMap((hole_id) => rows.map(([from, to, value]) => ({ hole_id, from, to, value })));
const project = (litho) => ({ collars: HOLES.map((hole_id, i) => ({ hole_id, x: (i % 2) * 100, y: Math.floor(i / 2) * 100, z: 500, length: 150 })), layers: { litho }, assays: [], assayElements: [], mapLayers: [], terrain: null, sections: [], explicitSurfaces: [], generatedSurfaces: [], stratStack: { units: [], faults: [] } });

test("one builder: A 0-1, B 50-51, A 100-101 are three runs; A 0-1 and A 99-100 two; touching rows one", () => {
  assert.deepEqual(holeRuns([{ unit: "A", from: 100, to: 101 }, { unit: "A", from: 0, to: 1 }, { unit: "B", from: 50, to: 51 }]).map((r) => [r.unit, r.from, r.to]), [["A", 0, 1], ["B", 50, 51], ["A", 100, 101]]);
  assert.equal(holeRuns([{ unit: "A", from: 0, to: 1 }, { unit: "A", from: 99, to: 100 }]).length, 2);
  assert.equal(holeRuns([{ unit: "A", from: 0, to: 1 }, { unit: "A", from: 1, to: 2 }]).length, 1);
  assert.deepEqual([...runsByHole(logs([[0, 1, "A"], [99, 100, "A"]])).values()][0].length, 2);
  const src = readFileSync(new URL("../src/lib/guide/guideFacts.js", import.meta.url), "utf8");
  assert.match(src, /holeRuns\(list\)/);
  assert.doesNotMatch(src, /last\.unit === q\.unit\) last\.to = Math\.max/); // the old copy is gone
});

test("guideFacts' counts keep their meaning across a gap in one unit", () => {
  clearGuideFacts();
  const gapped = guideFacts(project(logs([[0, 1, "A"], [99, 100, "A"], [100, 140, "B"]])));
  clearGuideFacts();
  const whole = guideFacts(project(logs([[0, 100, "A"], [100, 140, "B"]])));
  assert.deepEqual(gapped.contacts, whole.contacts);
  assert.equal(whole.order.returns.holes, 4); // both rocks taken, so the return count is read
  assert.deepEqual(gapped.order.returns, whole.order.returns); // A in two pieces does not 'return'
  clearGuideFacts();
  const single = guideFacts(project(logs([[0, 1, "A"], [99, 100, "A"]])));
  assert.equal(single.contacts.holes, 0); // two pieces of one unit are no contact
});
