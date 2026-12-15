// TASKS.csv #5060 (audit 36, GS-406) — a failed held-out training came back as the same None as too few holes, and the panel said "it needs
// 4 holes with the unit and an up-to-date add-on" even with both. The add-on now answers { unavailable: "few_holes" | "no_class" | "failed" }
// (tested with stand-ins by addons/geoml/tests/test_held_out.py, an injected training failure among them); the panel says which.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("the add-on gives a reason instead of None", () => {
  const m = read("../addons/geoml/geostrix_geoml/models.py");
  const body = m.slice(m.indexOf("def _held_out_check("), m.indexOf("def run_domain("));
  assert.doesNotMatch(body, /return None/);
  for (const why of ["few_holes", "no_class", "failed"]) assert.match(body, new RegExp(`"unavailable": "${why}"`));
  assert.ok(body.indexOf('"no_class"') < body.indexOf("trained = _domain_train("), "the classes are checked before training again");
});

test("the panel words each reason, and an old add-on's None as before", () => {
  const s = read("../src/components/PredictivePanel.jsx");
  assert.match(s, /const ho = res\.held_out, why = ho\?\.unavailable;/);
  assert.match(s, /ho && !why \? /);
  assert.match(s, /why === "failed" \? .*tr\("Held-back score failed: \{message\}\."/);
  assert.match(s, /why === "no_class" \? .*tr\("No held-back score: those holes lack the unit or other rock\."\)/);
  assert.match(s, /heldOut \? ` \$\{tr\("No held-back score: it needs 4 holes with the unit and an up-to-date add-on\."\)\}`/);
});
