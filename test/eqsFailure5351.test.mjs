// TASKS.csv #5351 — the equivalent-sources box: a failed run is said in the standard shape (what failed, the engine's words behind More).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/components/EqsGridBox.jsx", import.meta.url), "utf8");

test("#5351 the engine's failure and a failure placing the grid are standard errors", () => {
  assert.match(src, /const failed = \(e\) => \(\{ failure: describeError\(runFailure\(tr\("Gridding failed\."\), e\)\) \}\);/);
  for (const use of [/failed\(r\.error\)/, /setMsg\(failed\(err\)\)/]) assert.match(src, use);
  assert.match(src, /<PaneMsg msg=\{msg\.failure\}/);
  assert.doesNotMatch(src, /text: r\.error \}\); return/);
  assert.doesNotMatch(src, /text: err\.message \}/);
});

test("#5351 a cancelled run is still a note, not an error", () => {
  assert.match(src, /r\.cancelled \? \{ info: true, text: r\.error \}/);
});
