// TASKS.csv #4858 — a set's other elements are estimated without the primary's high-grade search, so their record does not claim one. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { MEMBER_OWN_KEYS } from "../src/lib/estimateSet.js";

test("#4858 the high-grade search is the primary's own record", () => {
  const params = { element: "Au", unit: "ppm", highGradeSearch: { atOrAbove: 5, unit: "ppm" }, searchRadiusM: 50 };
  const member = { ...params };
  for (const k of MEMBER_OWN_KEYS) delete member[k];
  assert.equal(member.highGradeSearch, undefined);
  assert.equal(member.searchRadiusM, 50);
});
