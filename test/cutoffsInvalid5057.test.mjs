// TASKS.csv #5057 (audit 36, GS-403) — the grade run's shell cut-offs: a typed entry that did not parse ("oops", 0, -1) was treated like an empty
// box, so the run drew a shell at the suggested P90 instead, and "1, abc" silently kept only 1. readShellCutoffs now says which tokens are not
// positive numbers; the panel stops before the run when any is, and uses the suggestion only for a blank box.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readShellCutoffs, parseShellCutoffs } from "../src/lib/geomlBodies.js";

test("blank: the suggestion's turn", () => {
  for (const s of ["", "   ", " ,; ", null, undefined]) assert.deepEqual(readShellCutoffs(s), { cutoffs: [], bad: [], blank: true }, String(s));
});

test("every invalid token is named, whatever else is typed", () => {
  assert.deepEqual(readShellCutoffs("oops").bad, ["oops"]);
  assert.deepEqual(readShellCutoffs("0").bad, ["0"]);
  assert.deepEqual(readShellCutoffs("-1").bad, ["-1"]);
  const mixed = readShellCutoffs("1, abc");
  assert.deepEqual(mixed.bad, ["abc"]);
  assert.equal(mixed.blank, false);
  assert.deepEqual(readShellCutoffs("2, 0.5; 1 1 x -3 0").bad, ["x", "-3", "0"]);
});

test("valid lists are read as before: positive, once each, ascending", () => {
  assert.deepEqual(readShellCutoffs("2, 0.5; 1 1"), { cutoffs: [0.5, 1, 2], bad: [], blank: false });
  assert.deepEqual(readShellCutoffs("1e3"), { cutoffs: [1000], bad: [], blank: false });
  assert.deepEqual(parseShellCutoffs("2, 0.5; 1 1 x -3 0"), [0.5, 1, 2]); // the old reader is unchanged
});

test("the panel checks the cut-offs before the run and uses the suggestion only for a blank box", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  const run = s.slice(s.indexOf("const runGrade = () => {"), s.indexOf("run(gradeLabel, \"grade\""));
  assert.match(run, /readShellCutoffs\(cutoffText\)/);
  assert.match(run, /typedCuts\.bad\.length/);
  assert.match(s, /typedCuts\.blank \? \(gradePlan\?\.cutSuggestion\?\.first \? \[gradePlan\.cutSuggestion\.first\] : \[\]\) : typedCuts\.cutoffs/);
  assert.doesNotMatch(s, /typed\.length \? typed :/);
});
