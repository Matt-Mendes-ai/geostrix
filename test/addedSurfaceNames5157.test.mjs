// TASKS.csv #5157 (found on the synthetic coal case) — a top GemPy returned a mesh for, but whose mesh was all cut away (no part near its own
// contacts), was left out of the count and still named: "Added 5 surfaces" followed by six names. The names now come from the surfaces added.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");

test("#5157 the 'Added n surfaces' notice names the surfaces it counts", () => {
  const at = src.indexOf('"Added {newMeshes} surfaces: {v2}.{rangeNote}"');
  assert.ok(at > 0);
  const line = src.slice(at, src.indexOf("\n", at));
  assert.match(line, /v2: addedLabels\.map\(\(l\) => `"\$\{l\}"`\)\.join\(", "\)/);
  assert.doesNotMatch(line, /specs\.filter\(\(s\) => byName\[s\.meshName\]/);
  assert.match(src, /newMeshes\.push\(mesh\);\s*addedLabels\.push\(spec\.label\);/);
});
