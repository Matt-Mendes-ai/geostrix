// Main's order of 2026-12-24 (found by side 2, no row): a refused inversion was said under Fine-tune…, off the screen when that fold was open, so Invert
// seemed to do nothing. The run's progress, its error and a refusal come above Fine-tune…; a refused forward model is said in the forward models' own tab
// (TASKS.csv #5779), a refused inversion in the inversion's.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");

test("what a run says sits above Fine-tune…, each refusal in its own tab", () => {
  const notes = src.slice(src.indexOf("const runNotes = ("), src.indexOf("const stepsShown"));
  for (const part of ["{running && (", "job.error && <div role=\"alert\"", "tr(\"Cancelled.\")", "{msg && forwardRun === forward && <div role={msg.ok ? \"status\" : \"alert\"}"]) {
    assert.ok(notes.includes(part), part);
    assert.equal(src.split(part).length, 2, `${part}: once`);
  }
  assert.match(src, /const fineTune = \(<>\{runNotes\}\{stepsShown && <AdvancedFold summary=\{tr\("Fine-tune…"\)\}/);
  assert.match(src, /needsMetres action=\{action\} fineTune=\{contacts \? null : fineTune\}/);
  assert.match(src, /<StructFitPanel [^\n]* fineTune=\{fineTune\}/); // #5779: Contacts has its own buttons, the notes and Fine-tune… over them
  assert.match(src, /const doPlan = async \(kind, extra = \{\}\) => \{\s*setForwardRun\(kind === "forward"\);/);
  for (const f of ["runForward = async", "runGeoForward = async", "nearestOrientation = "]) assert.match(src.slice(src.indexOf(f), src.indexOf(f) + 160), /setForwardRun\(true\)/, f);
});
