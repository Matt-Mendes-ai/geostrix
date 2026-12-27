// TASKS.csv #5779 (group 15) — Alteration from AI / CCPI on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 AI / CCPI: one screen, both cautions in view, and why Classify waits beside it", () => {
  const s = read("AlterationBoxModal");
  assert.match(s, /hint: valid \? "" : tr\("Each box needs min below max\."\)/);
  assert.match(s, /disabled: !valid \|\| \(fittedMode && !fitCodes\.length\) \}/);
  assert.ok(s.includes("{altCodes.length > 0 && (\n          <div data-trend-codes"), "the AI-up trend only with an alteration log");
});
