// TASKS.csv #5674 — the Trend helper read each SET of outcrop readings the store keeps as one reading, so no outcrop ever reached it. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gatherTrendData } from "../src/lib/trendHelperData.js";
import { trendCandidates } from "../src/lib/trendCandidates.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const E = 654000, N = 6100000;
// as the importer writes them and the store keeps them: sets, each with its rows
const set = (id, rows, more = {}) => ({ visible: true, size: 25, snapToTerrain: true, name: id, id, rows, ...more });
const beds = (n, dx = 0, type = "bedding", dip = 40, dipDir = 90) => parseStructureRows(Array.from({ length: n }, (_, i) => ({ e: E + dx + i * 5, n: N + i * 3, dip: dip + (i % 3), dd: dipDir + (i % 4), t: type })), { x: "e", y: "n", dip: "dip", dipDir: "dd", type: "t" }).rows;
const outcropCard = (d) => trendCandidates(d).candidates.find((c) => c.source === "structures");

test("#5674 the readings inside the stored sets reach the helper, all sets of one kind together", () => {
  const d = gatherTrendData({ surfaceStructures: [set("a", beds(7)), set("b", beds(5, 40)), set("empty", []), { id: "no rows" }] });
  assert.equal(d.structures.length, 12);
  assert.deepEqual(d.structures[0], { kind: "bedding (outcrop)", dip: 40, dipDir: 90, x: E, y: N, set: "a" /* #5737 */ });
  const c = outcropCard(d);
  assert.equal(c.n, 12);
  assert.equal(c.strength, "strong");
  assert.ok(Math.abs(c.dip - 41) < 1 && Math.abs(c.dipAzimuth - 91.5) < 1, `${c.dip} -> ${c.dipAzimuth}`);
});

test("#5674 a line's plunge is no plane's dip: lineations and fold hinges stay out, by their type or by the symbol the person chose", () => {
  const lines = [...beds(6, 0, "mineral lineation", 20, 10), ...beds(6, 0, "fold axis", 20, 10), ...beds(6, 0, "XL", 20, 10)];
  const d = gatherTrendData({ surfaceStructures: [set("a", [...beds(4), ...lines])], symbolByType: { XL: "lineation" } });
  assert.deepEqual([...new Set(d.structures.map((s) => s.kind))], ["bedding (outcrop)"]);
  assert.equal(d.structures.length, 4);
  const perSet = gatherTrendData({ surfaceStructures: [set("a", [...beds(4), ...beds(6, 0, "XL")], { symbolByType: { XL: "lineation" } })] }); // an older project's choice, on the set
  assert.equal(perSet.structures.length, 4);
});

test("#5674 types the importer has no class for are kept apart, never averaged together as 'other'", () => {
  const d = gatherTrendData({ surfaceStructures: [set("a", [...beds(4, 0, "banding"), ...beds(4, 0, "sill margin", 80, 200)])] });
  assert.deepEqual([...new Set(d.structures.map((s) => s.kind))], ["banding (outcrop)", "sill margin (outcrop)"]);
});

test("#5674 the pane hands the helper the person's symbol choices", () => {
  assert.match(readFileSync(new URL("../src/modules/viewer/TrendHelper.jsx", import.meta.url), "utf8"), /gatherTrendData\(\{ \.\.\.sources, gradeElement, [^}]*symbolByType: project\?\.structureSymbolByType \}\)/);
});
