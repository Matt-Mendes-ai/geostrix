// TASKS.csv #5059 (audit 36, GS-405) — the held-out check picked every 4th hole among all collars, so a hole with no log (or only left-out
// codes) could be "held out", never scored, and still counted. The split and its counts live in the add-on (models.py _held_out_split,
// tested with stand-ins by addons/geoml/tests/test_held_out.py, run in the add-on's CI); this pins the pieces the Node tests can see.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("the add-on picks among logged holes and reports picked and scored apart", () => {
  const m = read("../addons/geoml/geostrix_geoml/models.py");
  assert.match(m, /def _held_out_split\(p\):/);
  assert.match(m, /with_unit, without, held = _held_out_split\(p\)/);
  assert.match(m, /"holes_scored": len\(scored\)/);
});

test("the panel shows the scored count, the old field for an older add-on", () => {
  assert.match(read("../src/components/PredictivePanel.jsx"), /k: res\.held_out\.holes_scored \?\? res\.held_out\.holes_left_out/);
});

test("the add-on's CI runs the stand-in test", () => {
  assert.match(read("../.github/workflows/addon-geoml.yml"), /run: python tests\/test_held_out\.py/);
});
