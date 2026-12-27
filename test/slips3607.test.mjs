// TASKS.csv #3607 (Fireweed rehearsal, Macpass, step 5's small slips): (1) a grade shell run without the unsampled choice is a prompt, not 'Numeric model
// failed'; (3) a search the user typed (even the opening 50 m) is never replaced by the one from the spacing; (4) no backlog number in the shell's
// stored record; (7) the Block calculator's summary in the new model's unit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("the slips: a prompt, a typed search kept, no backlog number, the calculator's unit", () => {
  const r = read("modules/viewer/modellingRuns.js");
  assert.match(r, /if \(!u\.ready\) throw Object\.assign\(new Error\(tr\("Choose how the unsampled metres inside the sampled holes are read \(and, for barren, type their value\) before running\."\)\), \{ prompt: true \}\);/);
  assert.match(r, /e\?\.prompt \? \{ text: e\.message, level: "info" \}/);
  assert.doesNotMatch(r, /capped \(#803\)/, "(4) no backlog number in the stored record");
  const p = modellingPanesSource();
  assert.match(p, /onChange=\{\(v\) => \{ shellSearchTyped\.current = true;/); // #3926: NumberInput hands back the number
  assert.match(p, /if \(shellSearchAuto && !shellSearchTyped\.current && /);
  const c = read("components/BlockCalculatorModal.jsx");
  assert.match(c, /const inUnit = \(label\) => \(unit\.trim\(\) \? `\$\{label\} \(\$\{unit\.trim\(\)\}\)` : label\);/); // #5779: in the tiles' names
  assert.match(c, /\[inUnit\(tr\("Mean"\)\), fmt\(mean\)\]/); assert.match(c, /\[inUnit\(tr\("Lowest to highest"\)\), <Range/);
});
