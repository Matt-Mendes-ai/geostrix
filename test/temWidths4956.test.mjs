// TASKS.csv #4956 — gate widths that do not match stop the run. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { widthsProblem } from "../src/lib/temInvert.js";

test("#4956 too few, too many, negative or unreadable widths are a problem, named with the count needed", () => {
  const m = (widthsUs) => [{ group: { prefix: "LM" }, times: [1, 2, 3, 4], widthsUs }];
  for (const w of [[1, 1, 1], [1, 1, 1, 1, 1], [1, 1, -1, 1], [1, NaN, 1, 1]]) assert.deepEqual(widthsProblem(m(w)), { moment: "LM", need: 4 });
  for (const w of [null, [], [1, 0, 2, 3]]) assert.equal(widthsProblem(m(w)), null);
  assert.match(readFileSync(new URL("../src/components/TemInvertPanel.jsx", import.meta.url), "utf8"), /widthsProblem\(/);
});
