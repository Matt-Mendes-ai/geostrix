// TASKS.csv #5477, #5478 — the TEM, FDEM and borehole EM panes kept their state in a module variable: one project's soundings and models were on screen in
// the next project (and "Add the models to 3D" put them there), and a TEM inversion that ended after a tab switch wrote into the project shown.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import { useKeptPane } from "../src/lib/keptState.js";

const read = (f) => readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8");
const NONE = { result: null };
const pane = (scope) => { let out; renderToString(React.createElement(() => { out = useKeptPane(scope, "pane", NONE); return null; })); return out; };

test("a pane's state belongs to its project: another one starts empty, and a late write lands where the run began", () => {
  const [first, setA] = pane("A");
  assert.equal(first, NONE);
  setA({ result: "a survey" });
  assert.equal(pane("B")[0], NONE, "another project does not see it");
  assert.equal(pane("A")[0].result, "a survey");
  setA((o) => ({ ...o, pick: 2 })); // the setter a run holds since before the switch
  assert.deepEqual(pane("A")[0], { result: "a survey", pick: 2 });
  assert.equal(pane("B")[0], NONE);
});

test("none of the four panes keeps a module variable: each keeps its state under its project", () => {
  for (const f of ["FdemPane", "TemPane", "TemInvertPanel", "BoreholeEmPane"]) {
    const src = read(f);
    assert.doesNotMatch(src, /^let LAST\b/m, f);
    assert.match(src, /useKeptPane\(scopeOf\(getProjectToken\(\)\), "/, f);
  }
});

test("the two 1D inversions are project tasks: listed while they run, and nothing is written until their project is shown", () => {
  for (const [f, run, writes] of [["FdemPane", "runEm1dJob(", ["setSt((o) => ({ ...o, result: r"]], ["TemInvertPanel", "runTem1dJob(", ["save({ ...st, result", "placeModels("]]]) {
    const src = read(f), body = src.slice(src.indexOf("const run = async"));
    const start = body.indexOf("startProjectJob("), ran = body.indexOf(run), land = body.indexOf("await landed(job)");
    assert.ok(start > 0 && start < ran && ran < land, `${f}: registered, run, then landed`);
    for (const w of writes) assert.ok(body.indexOf(w, ran) > land, `${f}: ${w} only after landing`);
    assert.match(body, /job\.end\(\)/, f);
  }
});
