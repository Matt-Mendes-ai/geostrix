// TASKS.csv #5003 (Codex audit 33, GS-350) — the Downhole structure plot's picks were memoized on [picks, hole, type] but read the orientation-quality
// limit and its index too: changing "Any" to "<= 1" kept a quality-4 pick plotted (and in the histogram and the saved SVG) until the type changed,
// while the note below recounted on its own. The plotted rows and the note now come from one calculation (lib/downholePlotRows.js) keyed on all
// of them. Synthetic hole DH-23-001.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { downholePlotRows } from "../src/lib/downholePlotRows.js";
import { oriQualityIndex } from "../src/lib/oriQuality.js";

const picks = [
  { hole_id: "DH-23-001", depth: 11, dip: 60, azimuth: 90, value: "Vein" },
  { hole_id: "DH-23-001", depth: 31, dip: 50, azimuth: 80, value: "Vein" },
  { hole_id: "DH-23-001", depth: 45, alpha: 40, value: "Fault" },
  { hole_id: "DH-23-002", depth: 12, dip: 60, azimuth: 90, value: "Vein" },
];
const qIndex = oriQualityIndex({ rows: [{ hole_id: "DH-23-001", from: 0, to: 20, value: 4 }, { hole_id: "DH-23-001", from: 20, to: 50, value: 1 }] });

test("the limit in both directions, and a replaced quality layer, change the plotted rows and the note together", () => {
  const any = downholePlotRows(picks, { hole: "DH-23-001", typeFilter: "all", qualityMax: "", qIndex });
  assert.deepEqual(any.rows.map((p) => p.depth), [11, 31, 45]);
  const le1 = downholePlotRows(picks, { hole: "DH-23-001", typeFilter: "all", qualityMax: "1", qIndex });
  assert.deepEqual(le1.rows.map((p) => p.depth), [31, 45]);
  assert.deepEqual([le1.quality.dropped, le1.quality.total], [1, 3]); // the note counts the same eligible rows
  assert.deepEqual(downholePlotRows(picks, { hole: "DH-23-001", typeFilter: "all", qualityMax: "", qIndex }).rows.length, 3);
  const flat = oriQualityIndex({ rows: [{ hole_id: "DH-23-001", from: 0, to: 50, value: 1 }] });
  assert.equal(downholePlotRows(picks, { hole: "DH-23-001", typeFilter: "all", qualityMax: "1", qIndex: flat }).rows.length, 3);
  const vein = downholePlotRows(picks, { hole: "DH-23-001", typeFilter: "Vein", qualityMax: "1", qIndex });
  assert.deepEqual([vein.rows.length, vein.quality.total], [1, 2]);
});

test("wired: one memo on the limit and its index feeds the plot and the note", () => {
  const m = readFileSync(new URL("../src/components/DownholeStructurePlot.jsx", import.meta.url), "utf8");
  assert.match(m, /const plotRows = useMemo\(\(\) => downholePlotRows\(picks, \{ hole: activeHole, typeFilter: shownType, qualityMax, qIndex \}\), \[picks, activeHole, shownType, qualityMax, qIndex\]\);/);
  assert.match(m, /qualityNote\(plotRows\.quality, qualityMax, tr\)/);
});
