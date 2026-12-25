// TASKS.csv #5706 — viewImagery5706
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("a new satellite picture leaves the drilling under it visible; other rasters as before", () => {
  assert.match(readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8"), /\? 0\.6 [^\n]*: 0\.85, visible: true/);
});
