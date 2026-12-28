// TASKS.csv #1416 (review #1352) — the grade shell at its default cell size takes the cell that fits the block budget
// instead of failing, a cell size the geologist chose still fails with the hint; the two budget menus read alike.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NUMERIC_CELL_DEFAULT, BLOCK_BUDGETS, BLOCK_MODEL_BUDGETS, blockModelBudgetNote, gradeShellBudgetNote, cellToFit, gridBlockCount } from "../src/lib/estimationMeta.js";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
const panes = modellingPanesSource();
const viewer = viewerWithSidebar();

test("the default cell size is the shared constant", () => {
  assert.equal(NUMERIC_CELL_DEFAULT, 50); // Matt, 2026-11-20 (was 10)
  assert.match(viewer, /\[numericCellSize, setNumericCellSize\] = useState\(""\)/); // #5932: none typed
});

test("only the untouched default is resized, and the over-budget failure is kept for a chosen size", async () => {
  // #5932 — the choice is chooseShellCell's (lib/viewer/shellCell.js), which the pane asks as well
  const { chooseShellCell } = await import("../src/lib/viewer/shellCell.js"), points = [];
  for (let h = 0; h < 9; h++) for (let i = 0; i < 40; i++) points.push({ x: (h % 3) * 400, y: Math.floor(h / 3) * 400, z: -i * 10, v: i % 5, hole_id: `H${h}` });
  const at = (cell) => chooseShellCell({ points, gridPoints: points, cutoff: 2, cell, searchM: 200, padM: 200, budget: 5000, envelope: true });
  const free = at(null), typed = at(NUMERIC_CELL_DEFAULT);
  assert.equal(free.by, "budget"); assert.ok(free.blocks <= 5000 && free.cs > 50);
  assert.equal(typed.cs, 50); assert.ok(typed.blocks > 5000); // the run stops on it with the hint
  assert.doesNotMatch(runs, /setNumericCellSize\?\.\(fit\)/); // #3651: the box is left alone
  assert.match(runs, /if \(blocksNeeded > blockBudget\)/);
});

test("Silvertip-like extent: the fitted cell is within budget", () => {
  const bounds = { xmin: 0, xmax: 1510, ymin: 0, ymax: 1090, zmin: 0, zmax: 1390 }; // ~151 x 109 x 139 at 10 m
  const cell = 10; // the refit's arithmetic at the old 10 m default (the default is 50 m since Matt's 2026-11-20 settings)
  assert.ok(gridBlockCount(bounds, cell) > 200000);
  const fit = cellToFit(bounds, 200000, cell);
  assert.ok(gridBlockCount(bounds, fit) <= 200000);
  assert.ok(fit > cell && fit < 40);
  assert.ok(gridBlockCount(bounds, NUMERIC_CELL_DEFAULT) <= 1000000); // at 50 m the same extent fits the new 1,000,000-block budget
});

test("both budget menus give memory (the grade shell time too) in one form", () => {
  // #3581 — the 10 / 20 / 50 million notes say "up to" and the window's pause at the end
  for (const b of BLOCK_BUDGETS) assert.match(gradeShellBudgetNote(b), /^(fast|(up to )?≈ [\d.]+ (s|min)), (≈ [\d.]+ (MB|GB) of memory|about [\d.]+ GB more memory(; needs a computer with 8 GB or more)?)$/);
  // TASKS.csv #3256 — the block model's menu gives memory only (its time depends on the search and the composites in reach; the run says its time left)
  for (const b of BLOCK_MODEL_BUDGETS) assert.match(blockModelBudgetNote(b), /^≈ [\d.]+ (MB|GB) of memory$/);
  assert.match(panes, /tr\(gradeShellBudgetNote\(b\)\)/);
  assert.doesNotMatch(panes, /~2 min, ~70 MB/);
});

test("the refit is said, in the project the run started in", () => {
  assert.match(runs, /if \(cellRefit\) jobNotices\(\(p\) => \[\.\.\.p, /); // jobNotices: #3963
});
