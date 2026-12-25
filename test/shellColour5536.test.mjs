// TASKS.csv #5536 — grade shells take different colours on the section and in its key.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { nextShellColour, SHELL_COLOURS } = await import("../src/lib/shellColour.js");

test("six shells get six colours, the first stays orange, and a removed one's colour is used again", () => {
  const used = [];
  for (let i = 0; i < 6; i++) used.push(nextShellColour(used));
  assert.deepEqual(used, SHELL_COLOURS);
  assert.equal(used[0], 0xe2a63c);
  assert.equal(nextShellColour(used.filter((c) => c !== SHELL_COLOURS[2])), SHELL_COLOURS[2]);
  assert.ok(SHELL_COLOURS.includes(nextShellColour(used)));
  assert.match(readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"), /color: newShellColour\(Object\.values\(implicitMeshesRef\.current\)[^\n]*nextShellColour\)/);
});
