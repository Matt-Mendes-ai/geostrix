// TASKS.csv #5538 — a code's colour came from the order codes were first seen in the whole app session, so the same file looked different after
// other projects had been opened. Each open project now has its own set.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { colorForLithology, setColourProject } from "../src/lib/layers.js";

test("a project's codes take the same colours whatever another project showed before it", () => {
  setColourProject("a");
  const alone = ["SHL5538", "SST5538", "LMS5538"].map(colorForLithology);
  setColourProject("b");
  ["XA5538", "XB5538"].map(colorForLithology);
  setColourProject("c"); // the same file, opened after the others
  assert.deepEqual(["SHL5538", "SST5538", "LMS5538"].map(colorForLithology), alone);
  setColourProject("a"); // a tab shown again keeps what it had, in whatever order it is asked
  assert.deepEqual(["LMS5538", "SHL5538"].map(colorForLithology), [alone[2], alone[0]]);
});

test("a project that was reprojected (a new key for the same data) keeps its colours", () => {
  setColourProject("d");
  const before = ["P5538", "Q5538"].map(colorForLithology);
  setColourProject("e"); // the load names the new key first
  setColourProject("e", "d");
  assert.deepEqual(["Q5538", "P5538"].map(colorForLithology), [before[1], before[0]]);
});

test("the store names the shown project wherever its key changes", () => {
  const s = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  const changes = (s.match(/projectKeyRef\.current = (restoreKeyRef\.current \|\| )?newProjectKey\(\)/g) || []).length;
  assert.equal((s.match(/setColourProject\(projectKeyRef\.current\)/g) || []).length, changes);
  assert.equal((s.match(/setColourProject\(projectKeyRef\.current, keyBefore\)/g) || []).length, 2, "both reprojections");
});
