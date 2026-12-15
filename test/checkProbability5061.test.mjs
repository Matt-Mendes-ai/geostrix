// TASKS.csv #5061 (audit 36, GS-407) — the add-on rounded the probabilities at the check points to 3 decimals, so 0.5004 came back as 0.5 and
// scoreIntercepts (reached: over 0.5, as training's fit check counts) marked it missed. The add-on now sends full precision (stand-in test:
// addons/geoml/tests/test_check_probability.py, in the add-on's CI); the app compares the full values and rounds only what it shows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { scoreIntercepts } from "../src/lib/geomlIntercepts.js";

const spans = [0, 1, 2].map((i) => ({ hole_id: "DH-1", from: i * 10, to: i * 10 + 2, start: i, count: 1 }));

test("below, at and above the line", () => {
  const r = scoreIntercepts(spans, [0.4996, 0.5, 0.5004]);
  assert.equal(r.reached, 1);
  assert.deepEqual(r.missed.map((m) => m.best), [0.4996, 0.5]);
});

test("the add-on sends the probabilities unrounded", () => {
  const m = fs.readFileSync(new URL("../addons/geoml/geostrix_geoml/models.py", import.meta.url), "utf8");
  const fn = m.slice(m.indexOf("def _probabilities_at("), m.indexOf("def ", m.indexOf("def _probabilities_at(") + 10));
  assert.doesNotMatch(fn, /\.round\(/);
  assert.match(fs.readFileSync(new URL("../.github/workflows/addon-geoml.yml", import.meta.url), "utf8"), /run: python tests\/test_check_probability\.py/);
});
