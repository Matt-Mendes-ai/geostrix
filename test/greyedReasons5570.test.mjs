// TASKS.csv #5570 — a greyed button in Modelling codes says why.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("#5570 each greyed Modelling codes button states its reason", () => {
  const pane = src("components/ModellingCodesPane.jsx");
  const tags = pane.split(/\r?\n/).filter((l) => /disabled=\{(!!metresBlock|!numberCodes)/.test(l));
  assert.equal(tags.length, 4); // build a body, auto-number, and the two sheet buttons
  for (const l of tags) assert.match(l, /title=\{(metresBlock\(\)|numberCodes)/, l.trim().slice(0, 90));
  const sheets = tags.filter((l) => l.includes("dipMissing"));
  assert.equal(sheets.length, 2);
  for (const l of sheets) assert.match(l, /title=\{metresBlock\(\) \|\| \(!numberCodes\.length \? tr\("Choose a code first\."\) : dipMissing \? tr\("A dip needs both /);
});
