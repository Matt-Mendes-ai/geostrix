// TASKS.csv #5779 group 15: the Arabic labels no reader has checked are listed in docs/arabic-labels-to-read.md, as they are in use
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("#5779 the Arabic labels no reader has seen are listed, and are the ones in use", () => {
  const ar = JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8"));
  const rows = [...fs.readFileSync(new URL("../docs/arabic-labels-to-read.md", import.meta.url), "utf8").matchAll(/^\| `([^`]+)` \| ([^|]+) \|/gm)];
  assert.ok(rows.length, "take this test out with the last row");
  for (const [, en, text] of rows) assert.equal(ar[en]?.trim(), text.trim(), en);
});
