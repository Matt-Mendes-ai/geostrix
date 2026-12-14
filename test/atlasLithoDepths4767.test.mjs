// TASKS.csv #4767 — the atlas {lithology_summary} rounded every depth to whole metres: Q 0.10-0.40 m and R 0.40-0.49 m printed
// '0-0m Q, 0-0m R', losing both thicknesses and their shared contact. A hole's depths now print with the fewest decimals (up to 3)
// that keep every distinct depth distinct, and a whole-metre depth stays whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { holeAtlasValues } from "../src/lib/atlas.js";

const summary = (rows) => holeAtlasValues("DH-23-001", [{ hole_id: "DH-23-001", x: 0, y: 0, z: 0 }], { litho: rows.map(([from, to, value]) => ({ hole_id: "DH-23-001", from, to, value })) }).lithology_summary;

test("sub-metre units keep their thickness and their shared contact", () => {
  assert.equal(summary([[0.1, 0.4, "Q"], [0.4, 0.49, "R"]]), "0.1-0.4m Q, 0.4-0.49m R");
});

test("whole-metre logs print as before, with no added decimals", () => {
  assert.equal(summary([[0, 12, "OBN"], [12, 55, "V1"], [55, 120.0, "V2"]]), "0-12m OBN, 12-55m V1, 55-120m V2");
});

test("a mixed log adds decimals only where a depth has them", () => {
  assert.equal(summary([[0, 12, "OBN"], [12, 12.5, "V1"], [12.5, 30, "V2"]]), "0-12m OBN, 12-12.5m V1, 12.5-30m V2");
});

test("a gap stays a gap: 12.4 and 12.45 are not printed as one contact", () => {
  assert.equal(summary([[0, 12.4, "A"], [12.45, 20, "B"]]), "0-12.4m A, 12.45-20m B");
});

test("float noise does not add decimals; three decimals at most", () => {
  assert.equal(summary([[0, 0.1 + 0.2, "A"], [0.3, 1, "B"]]), "0-0.3m A, 0.3-1m B");
  assert.equal(summary([[0, 1.0004, "A"], [1.0006, 2, "B"]]), "0-1m A, 1.001-2m B");
});

test("no lithology still says so", () => {
  assert.equal(summary([]), "No lithology logged");
});
