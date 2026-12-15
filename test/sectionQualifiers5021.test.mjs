// TASKS.csv #5021 (Codex audit 34, GS-367) — a section keeps the < / > of a result: below detection starts no intercept, over range says so
import test from "node:test";
import assert from "node:assert/strict";
import { sectionAssayPoints } from "../src/lib/sectionAssayPoints.js";
import { sectionIntercepts } from "../src/lib/sectionIntercepts.js";
import { row } from "./helpers/interceptRef.mjs";

const make = (rows) => sectionAssayPoints(rows, { sym: "Au", idx: 0, u: "ppm", style: {}, color: () => "#000", label: () => "" }).points;

test("#5021 a '<2' result at a cut-off of 1 makes no intercept", () => {
  assert.deepEqual(sectionIntercepts(make([row("H1", 0, 1, 2, { qualifiers: { Au: "<" } })]), { cutoffs: { Au: 1 } }), []);
});

test("#5021 an over-range result marks the label as a minimum", () => {
  const [c] = sectionIntercepts(make([row("H1", 0, 1, 10, { qualifiers: { Au: ">" } })]), { cutoffs: { Au: 1 } });
  assert.equal(c.text, "1.00 m @ ≥10 g/t Au");
});
