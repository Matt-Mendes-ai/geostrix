// TASKS.csv #5605 — a line placed on the Place step is placed in the kept line, which the 3D run reads
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placementChanged, mergeSavedLine } from "../src/lib/dcipBind.js";
import { lineIn3d } from "../src/lib/dcip3d.js";

const blank = { x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null };
const placed = { ...blank, x0: "500000", y0: "6000000", x1: "500400", y1: "6000000" };
const kept = { id: "a", name: "L1", readings: [[0, 10, 20, 30]], rho: [100], ip: null, line: blank };

test("#5605 a whole new position is written; a half-typed or unchanged one is not", () => {
  assert.equal(placementChanged(blank, placed), true);
  assert.equal(placementChanged(blank, { ...blank, x0: "500000" }), false);
  assert.equal(placementChanged(placed, blank), false); // a blank pane never clears a kept position
  assert.equal(placementChanged(placed, { ...placed, pts: null, positions: undefined }), false);
  assert.equal(placementChanged(placed, { ...placed, ground: "1200" }), true);
});

test("#5605 only the position changes in the kept line, and the 3D run then has it placed", () => {
  assert.equal(lineIn3d(kept, null).reason, "not placed");
  const now = mergeSavedLine(kept, { name: "L1", line: placed });
  assert.equal(now.id, "a");
  assert.deepEqual(now.rho, [100]);
  assert.notEqual(lineIn3d(now, null).reason, "not placed");
  assert.match(readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8"), /placementChanged\(kept\.line, line\)/);
});
