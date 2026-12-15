// TASKS.csv #5019 (Codex audit 34, GS-365) — a section ranks and labels intercepts over their sampled metres, as Best intercepts does
import test from "node:test";
import assert from "node:assert/strict";
import { sectionIntercepts } from "../src/lib/sectionIntercepts.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";
import { row, units, sectionPoints } from "./helpers/interceptRef.mjs";

// GAP: two 1 m assays at 3 g/t, 2 m apart (6 gram-metres); SOLID: a continuous 2 m at 5 g/t (10)
const rows = [row("GAP", 0, 1, 3), row("GAP", 3, 4, 3), row("SOLID", 0, 2, 5)];

test("#5019 the section's top intercept is Best intercepts' top one", () => {
  const best = computeBestIntercepts(rows, "Au", "ppm", units, { cutoff: 1, maxInternalDilution: 2 });
  assert.equal(best[0].hole_id, "SOLID");
  const sec = sectionIntercepts(sectionPoints(rows), { cutoffs: { Au: 1 }, top: 1 });
  assert.equal(sec[0].hole_id, "SOLID");
});

test("#5019 a label over a gap says its sampled metres", () => {
  const gap = sectionIntercepts(sectionPoints(rows), { cutoffs: { Au: 1 } }).find((c) => c.hole_id === "GAP");
  assert.equal(gap.text, "4.00 m (2.00 sampled) @ 3 g/t Au");
  assert.equal(gap.gt, 6);
  const solid = sectionIntercepts(sectionPoints(rows), { cutoffs: { Au: 1 } }).find((c) => c.hole_id === "SOLID");
  assert.ok(!solid.text.includes("sampled"));
});
