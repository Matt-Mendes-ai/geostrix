// TASKS.csv #5593 — outcrop measurements: the same question, and longitude / latitude columns.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("outcrop measurements: longitude / latitude mapped, and the project's preselected CRS is no answer for degrees", () => {
  const s = src("components/SurfaceMappingPanel.jsx");
  assert.match(s, /lonLatColumns\(headers, res\.data\)/);
  assert.match(s, /degreesState\(\{ project, rows: pendingStruct\.rows/);
  assert.match(s, /if \(degreesText\(degrees\)\) return setStructMsg/);
});
