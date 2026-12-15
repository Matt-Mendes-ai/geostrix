// TASKS.csv #5153 (audit 40, GS-490) — Best intercepts' cut-off offered in Grade statistics was keyed by the project's NAME: two projects of one name shared it, and a cut-off set to 0 left the
// earlier positive one on offer. It is keyed by the project in the tab (the same scope as the dialogs' kept settings: tab and project sequence, which a rename does not change), and 0 clears it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rememberInterceptCutoff, interceptCutoffFor } from "../src/lib/interceptCutoff.js";
import { scopeOf } from "../src/lib/keptState.js";

test("two projects of one name have scopes of their own", () => {
  const a = scopeOf({ tabId: "t1", seq: 3 }), b = scopeOf({ tabId: "t1", seq: 4 }), other = scopeOf({ tabId: "t2", seq: 3 });
  rememberInterceptCutoff(a, "Au", "ppm", 100);
  assert.equal(interceptCutoffFor(a, "Au", "ppm"), 100);
  assert.equal(interceptCutoffFor(b, "Au", "ppm"), null, "a second project that is also called 'Prospect'");
  assert.equal(interceptCutoffFor(other, "Au", "ppm"), null);
});

test("setting the cut-off to 0 clears the offer (and so does anything that is not a positive number)", () => {
  const s = scopeOf({ tabId: "t1", seq: 9 });
  rememberInterceptCutoff(s, "Cu", "ppm", 100);
  rememberInterceptCutoff(s, "Cu", "ppm", 0);
  assert.equal(interceptCutoffFor(s, "Cu", "ppm"), null);
  rememberInterceptCutoff(s, "Cu", "ppm", 50);
  rememberInterceptCutoff(s, "Cu", "ppm", NaN);
  assert.equal(interceptCutoffFor(s, "Cu", "ppm"), null);
  rememberInterceptCutoff(s, "Cu", "ppm", 50);
  assert.equal(interceptCutoffFor(s, "Cu", "ppm"), 50, "a positive one is remembered again");
});

test("both tools key by the project in the tab, not its name", () => {
  const B = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(B, /rememberInterceptCutoff\(keptScope, symbol, unit, cutoff\)/);
  const G = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(G, /interceptCutoffFor\(scopeOf\(getProjectToken\?\.\(\)\), symbol, unit\)/);
  assert.doesNotMatch(G, /interceptCutoffFor\(project\?\.name/);
});
