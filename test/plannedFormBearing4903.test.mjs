// TASKS.csv #4903 (Codex audit 27, GS-255) — the form's true bearing, used for a sheet with no azimuth column, was converted to grid twice
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { holesToGrid } from "../src/lib/plannedImport.js";

test("a bearing is converted once, at each hole's own collar, and kept as entered", () => {
  const holes = [{ x: 1, y: 0, z: 0, azimuth: 90, dip: -60, length: 100 }, { x: 2, y: 0, z: 0, azimuth: 359, dip: -60, length: 100 }];
  const r = holesToGrid(holes, "true", "2026-12-14", (x) => ({ offset: 2 * x }));
  assert.deepEqual(r.holes.map((h) => [h.azimuth, h.azimuthEntered.value, h.azimuthEntered.ref]), [[92, 90, "true"], [3, 359, "true"]]);
});

test("Import CSV takes the form's angle as typed and does not ask about the file's", () => {
  const p = fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8");
  assert.match(p, /const fromRef = r\.usedFallback \|\| await askConfirm\(tr\("Are the azimuths in \{f\}/);
  const form = p.slice(p.indexOf("if (r.noOrientation && r.missing.join"), p.indexOf("r = plannedHolesFromRows(rows, headers, { fallback"));
  assert.ok(form.includes("wrap360(ang.azimuth)") && !form.includes("azOffset"), form);
});
