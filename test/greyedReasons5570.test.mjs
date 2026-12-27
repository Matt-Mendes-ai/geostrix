// TASKS.csv #5570 — a greyed button in Modelling codes says why.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("#5570 each greyed Modelling codes button states its reason", () => {
  const pane = src("components/ModellingCodesPane.jsx");
  const tags = pane.split(/\r?\n/).filter((l) => /disabled(=\{|: )(sheetOff|!numberCodes)/.test(l));
  assert.equal(tags.length, 3); // Number, and the two sheet buttons (#5779)
  for (const l of tags) assert.match(l, /title(=\{sheetTitle\}|: numberCodes)/, l.trim().slice(0, 90));
  assert.match(pane, /const sheetTitle = metresBlock\(\) \|\| \(!numberCodes\.length \? tr\("Choose a code first\."\) : dipMissing \? tr\("A dip needs both /);
});
