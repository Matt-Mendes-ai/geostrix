// TASKS.csv #5379 — Data QC's Re-run is off only while a check runs, and its tooltip says so.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the disabled Re-run says it is checking, and the dialog shows a step's own tooltip", () => {
  assert.match(read("src/components/DataQCModal.jsx"), /disabled: !!progress, title: progress \? tr\("Checking \{n\} holes…", \{ n: \(collars \|\| \[\]\)\.length \}\) : undefined \}/);
  assert.match(read("src/components/StepDialog.jsx"), /title=\{p\.disabled && step\.hint \? step\.hint : p\.title\}/);
});
