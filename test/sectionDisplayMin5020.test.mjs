// TASKS.csv #5020 (Codex audit 34, GS-366) — the 3D view's display minimum hides markers; it does not change a section's intercepts
import test from "node:test";
import assert from "node:assert/strict";
import { sectionAssayPoints } from "../src/lib/sectionAssayPoints.js";
import { sectionIntercepts } from "../src/lib/sectionIntercepts.js";
import { row, near } from "./helpers/interceptRef.mjs";

const rows = [row("H1", 0, 1, 2), row("H1", 1, 2, 0), row("H1", 2, 3, 2)];
const make = (style) => sectionAssayPoints(rows, { sym: "Au", idx: 0, u: "ppm", style, color: () => "#000", label: () => "" });

test("#5020 a display minimum hides the measured zero and leaves the intercept at 1.333 g/t", () => {
  const all = make({}), cut = make({ minCutoff: 1 });
  assert.equal(all.points.length, 3);
  assert.equal(cut.points.length, 2, "the zero is not drawn");
  for (const p of [all, cut]) {
    const [c] = sectionIntercepts([...p.points, ...p.below], { cutoffs: { Au: 1 } });
    assert.ok(near(c.grade, 4 / 3) && near(c.sampledM, 3), `${c.grade} over ${c.sampledM}`);
  }
});
