// TASKS.csv #4902 (Codex audit 27, GS-254) — a collar solve that never settled was written to the form and announced as on the terrain, 6 m under it
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { solveCollarForTarget } from "../src/lib/holePlanning.js";

const target = { x: 0, y: 0, z: 0 };

test("steep ground: the collar is found on it", () => {
  const groundAt = (x) => 100 + 0.9 * x;
  const r = solveCollarForTarget(target, 90, -45, { groundAt });
  assert.equal(r.converged, true);
  assert.ok(Math.abs(r.x + 100 / 1.9) < 0.1 && Math.abs(r.z - 100 / 1.9) < 0.1, `${r.x} ${r.z}`);
  assert.ok(Math.abs(groundAt(r.x) - r.z) < 0.05);
  // steeper still: the fixed-point walk runs away from it
  const steep = solveCollarForTarget(target, 90, -45, { groundAt: (x) => 100 + 3 * x });
  assert.ok(steep.converged && Math.abs(steep.z - 25) < 0.1, String(steep.z));
});

test("ground the line never reaches: no collar", () => {
  const r = solveCollarForTarget(target, 90, -45, { groundAt: (x) => 100 - 2 * x });
  assert.ok(!r || r.converged === false);
  // the form: an unsettled collar is dropped before anything is written
  const pane = fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8");
  const drop = pane.indexOf("if (r && !r.converged) r = null;");
  assert.ok(drop > pane.indexOf("const solveCollar = () =>") && drop < pane.indexOf("lastSolved.current = [Math.round(r.x"));
});
