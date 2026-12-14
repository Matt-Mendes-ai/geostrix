// TASKS.csv #4877 (Codex audit 25, GS-229) — a typed recovery of 0 on an extra metal was priced at 100 %
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { alsoRecovery, recoveryOutOfRange } from "../src/lib/pitForm.js";

test("blank is 100 %, a typed number is itself, and only above 0 up to 100 runs", () => {
  assert.equal(alsoRecovery(""), 100);
  assert.equal(alsoRecovery(undefined), 100);
  assert.equal(alsoRecovery("0"), 0);
  assert.equal(alsoRecovery("85"), 85);
  assert.equal(recoveryOutOfRange(""), false);
  assert.equal(recoveryOutOfRange("100"), false);
  for (const v of ["0", "101", "-1"]) assert.equal(recoveryOutOfRange(v), true, v);
});

test("the pane prices the typed number and holds the run on one out of range", () => {
  const pane = fs.readFileSync("src/components/PitShellPane.jsx", "utf8");
  assert.match(pane, /recovery: alsoRecovery\(px\.recovery\) \}/);
  assert.match(pane, /const missing = [^\n]*\|\| alsoBad/);
  assert.match(pane, /if \(alsoBad\) return byRecoveryMessage\(alsoLabel\(alsoBad\)\);/);
});
