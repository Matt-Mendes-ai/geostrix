// TASKS.csv #5706 — viewShell5706
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("a new grade shell is see-through enough to show the holes inside it", () => {
  assert.match(readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"), /nextShellColour\([^\n]*transparent: true, opacity: 0\.45/);
});
