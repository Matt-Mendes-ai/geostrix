// TASKS.csv #5013 (Codex audit 33, GS-360) — choose Vein in a hole with veins, then a hole with only Dyke: the type list changed but the filter
// stayed Vein, an option the select no longer had, and the plot drew nothing though the hole has a reading. The type shown is the chosen one
// when the hole has it, else All types, in the plot and in the select; a type both holes have is kept. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { downholePlotRows, holeTypes, shownTypeOf } from "../src/lib/downholePlotRows.js";

const picks = [
  { hole_id: "DH-23-001", depth: 10, dip: 60, azimuth: 90, value: "Vein" },
  { hole_id: "DH-23-001", depth: 20, dip: 40, azimuth: 10, value: "Dyke" },
  { hole_id: "DH-23-002", depth: 15, dip: 70, azimuth: 120, value: "Dyke" },
];

test("Vein chosen, then a Dyke-only hole: the plot shows its Dyke; Dyke chosen stays Dyke in both holes", () => {
  const t2 = holeTypes(picks, "DH-23-002");
  assert.deepEqual(t2, ["Dyke"]);
  const shown = shownTypeOf("Vein", t2);
  assert.equal(shown, "all");
  assert.equal(downholePlotRows(picks, { hole: "DH-23-002", typeFilter: shown }).rows.length, 1);
  assert.equal(shownTypeOf("Dyke", t2), "Dyke");
  assert.equal(shownTypeOf("Dyke", holeTypes(picks, "DH-23-001")), "Dyke");
});

test("wired: the plot and the select use the type shown, and an unavailable choice is reset", () => {
  const m = readFileSync(new URL("../src/components/DownholeStructurePlot.jsx", import.meta.url), "utf8");
  assert.match(m, /const shownType = shownTypeOf\(typeFilter, types\);/);
  assert.match(m, /useEffect\(\(\) => \{ if \(shownType !== typeFilter\) setTypeFilter\(shownType\); \}, \[shownType, typeFilter\]\);/);
  assert.match(m, /<select value=\{shownType\} onChange=\{\(e\) => setTypeFilter\(e\.target\.value\)\}/);
});
