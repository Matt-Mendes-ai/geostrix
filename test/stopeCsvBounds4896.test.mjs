// TASKS.csv #4896 (Codex audit 26, GS-248) — the CSV bounds of a leaning stope were its bottom ring's alone
import test from "node:test";
import assert from "node:assert/strict";
import { stopeOutlines, stopeRows } from "../src/lib/stopeOutlines.js";
import { block, opts } from "./helpers/stopeRef.mjs";

test("#4896 the bounds hold both rings of a 45 degree stope", () => {
  const r = stopeOutlines({ cells: [block({ z: 2, dz: 4 })] }, { ...opts, levelH: 4, dipDeg: 45, dipDirDeg: 90 });
  const [row] = stopeRows(r, "ppm");
  assert.deepEqual([row.min_x, row.max_x, row.min_y, row.max_y], [-2, 3, 0, 1]);
});
