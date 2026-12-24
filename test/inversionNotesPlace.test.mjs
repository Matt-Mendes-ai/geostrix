// Main's order of 2026-12-24 (found by side 2, no row): a refused inversion was said under Fine-tune…, off the screen when that fold was open, so Invert
// seemed to do nothing. The run's progress, its error and a refusal now come between the Invert button and Fine-tune…; a forward model's stay above the
// Forward models fold, whose buttons are below.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");

test("what an inversion says sits above Fine-tune…, a forward model's above its own fold", () => {
  const notes = src.slice(src.indexOf("const runNotes = ("), src.indexOf("const stepsShown"));
  for (const part of ["{running && (", "job.error && <div role=\"alert\"", "tr(\"Cancelled.\")", "{msg && <div role={msg.ok ? \"status\" : \"alert\"}"]) {
    assert.ok(notes.includes(part), part);
    assert.equal(src.split(part).length, 2, `${part}: once`);
  }
  assert.match(src, /fineTune=\{<>\{!forwardRun && runNotes\}<AdvancedFold summary=\{tr\("Fine-tune…"\)\}/);
  assert.match(src, /\{\(forwardRun \|\| !stepsShown\) && runNotes\}\s*\{engine\?\.available && \(\s*<MoreFold summary=\{tr\("Forward models…"\)\}/);
  assert.match(src, /const doPlan = async \(kind, extra = \{\}\) => \{\s*setForwardRun\(kind === "forward"\);/);
  for (const f of ["runForward = async", "runGeoForward = async", "nearestOrientation = "]) assert.match(src.slice(src.indexOf(f), src.indexOf(f) + 160), /setForwardRun\(true\)/, f);
});
