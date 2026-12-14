// TASKS.csv #1814 (review #1646, Kodiak) — a see-through block model is re-sorted back to front once the camera has stopped for 150 ms,
// not every 150 ms of an orbit: each sort rewrote and re-uploaded every instance (76k blocks, ~5 MB). The behaviour: voxelResort4776.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const m = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
const sort = readFileSync(new URL("../src/lib/viewer/voxelSort.js", import.meta.url), "utf8");

test("the transparent re-sort waits for the camera to settle", () => {
  assert.match(sort, /if \(now - movedAt < interval \|\| now - lastAt < interval\) return;/);
  // the loop stays at full rate for IDLE_AFTER_MS (400) after the last move, longer than the settle (150): the sort runs before it idles
  assert.ok(sort.includes("export function makeVoxelResorter(interval = 150)") && m.includes("const IDLE_AFTER_MS = 400;"));
});
