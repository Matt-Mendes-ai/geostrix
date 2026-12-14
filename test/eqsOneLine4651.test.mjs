// TASKS.csv #4651 — draped equivalent-source gridding of readings along one line (a QhullError from the engine). The pane checks the
// readings' width first: at one height it offers the level grid there, else it says a line defines no surface. The engine refuses the
// same case in words (python-sidecar/tests/test_pfields.py check_eqs_line_4651).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planWidth } from "../src/lib/planWidth.js";

const at = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test("the width across the long axis: none on a straight line, small near one, the line spacing on a two-line survey", () => {
  assert.ok(planWidth(at(16, (i) => ({ x: 20 * i, y: 20 * i }))) < 1e-9);
  assert.ok(planWidth(at(16, (i) => ({ x: 500000 + 20 * i, y: 6000000 }))) < 1e-6, "large coordinates");
  assert.ok(Math.abs(planWidth(at(40, (i) => ({ x: 25 * i, y: i % 2 }))) - 1) < 0.1, "jitter of 1 m");
  assert.ok(Math.abs(planWidth(at(40, (i) => ({ x: 25 * (i >> 1), y: (i % 2) * 100 }))) - 100) < 1, "two lines 100 m apart");
  assert.equal(planWidth([]), 0);
  assert.equal(planWidth([{ x: 1, y: 2 }]), 0);
});

test("the pane stops before the engine: equal heights offer that level, varying ones ask for an elevation", () => {
  const box = readFileSync(new URL("../src/components/EqsGridBox.jsx", import.meta.url), "utf8");
  assert.match(box, /if \(draped && planWidth\(pts\) < cellM\) \{/);
  assert.match(box, /setMsg\(zMax - zMin <= 0\.5 \? \{ info: false, text: tr\("Readings on one line: no surface\."\), level: \+zMedian\.toFixed\(1\) \}/);
  assert.match(box, /tr\("One line cannot define a surface: enter an elevation\."\)/);
  assert.match(box, /\{msg\?\.level != null && <button[^\n]*setElev\(String\(msg\.level\)\)[^\n]*tr\("Use \{z\} m", \{ z: msg\.level \}\)/);
});
