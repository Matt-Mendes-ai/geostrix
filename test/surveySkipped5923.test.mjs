// TASKS.csv #5923 — a point survey on a local mine grid: a row its tie could not place was said twice, as "skipped" and as "Left out"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
test("#5923 the rows with no value are counted before the grid leaves any out", () => {
  const f = g.slice(g.indexOf("const confirmImportXYZ = async")), at = (s) => { const i = f.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at("const skipped = ") < at("const placed = xyzPending.grid;") && at("const skipped = ") < at("await rowsOntoGrid(project, mapped") && at("const skipped = ") > at("const noFix = "));
});
