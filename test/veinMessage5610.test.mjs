// TASKS.csv #5610 — a healthy vein's message says its walls "cannot cross", which the wording test reads as a failure: it was shown in red.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notice, noticeLevel } from "../src/lib/notices.js";

const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");

test("the message about the walls is a plain one, whatever its words", () => {
  const line = runs.split(/\r?\n/).find((l) => l.includes("the walls stand half the thickness either side of one midplane"));
  const said = /notice\("((?:[^"\\]|\\.)*)"/.exec(line)[1].replace(/\\"/g, '"');
  assert.equal(noticeLevel(notice(said)), "error", "the words alone still read as a failure");
  assert.match(line, /\{ \.\.\.notice\(.*\), level: "info" \}\]\);\s*$/);
  assert.equal(noticeLevel({ ...notice(said), level: "info" }), "info");
});

test("a vein whose walls miss it still warns as a failure", () => {
  assert.match(runs, /asFailure\(notice\("\\"\{label\}\\": its walls miss the logged vein/);
});
