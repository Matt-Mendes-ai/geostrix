// TASKS.csv #5069 (Codex audit 37, GS-415) — with Model area set to the checked holes, the grade shell run reads only their collars and assays, but
// the guide read the whole project: four unchecked holes a kilometre away moved the proposed cut-off and search. Collars and assays are now scoped
// together, as the run scopes them, before any default is read. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { HOLES, collarsOf, baseAssays, ctxOf } from "./helpers/guidedGrade.mjs";

const FAR = ["DH-24-101", "DH-24-102", "DH-24-103", "DH-24-104"];
const settings = (r) => (r.ok ? [r.values.list[1], r.values.list[4], r.values.list[5]] : r.verdict);

test("checked area: changing distant unchecked holes leaves the cut-off, the search and the holes per block unchanged", () => {
  const near = collarsOf(), far = collarsOf(FAR, 1000), visibleHoles = Object.fromEntries(FAR.map((h) => [h, false]));
  const prep = { modelArea: "checked", visibleHoles };
  const alone = GRADE.auto(ctxOf(near, baseAssays(), prep), "Au");
  assert.equal(alone.ok, true, JSON.stringify(alone.verdict));
  const farHigh = baseAssays(FAR).map((a) => ({ ...a, values: { Au: a.values.Au * 40 } }));
  assert.deepEqual(settings(GRADE.auto(ctxOf([...near, ...far], [...baseAssays(), ...farHigh], prep), "Au")), settings(alone));
  const farLow = baseAssays(FAR).map((a) => ({ ...a, values: { Au: a.values.Au / 40 } }));
  assert.deepEqual(settings(GRADE.auto(ctxOf([...near, ...far], [...baseAssays(), ...farLow], prep), "Au")), settings(alone));
  // Whole property: the far holes count, as the run counts them
  assert.notDeepEqual(settings(GRADE.auto(ctxOf([...near, ...far], [...baseAssays(), ...farHigh], { modelArea: "all", visibleHoles }), "Au")), settings(alone));
});
