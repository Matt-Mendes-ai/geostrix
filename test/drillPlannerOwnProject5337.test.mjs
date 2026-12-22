// TASKS.csv #5337 — the drill planner's runs did not belong to a project: finished after a tab switch, a prediction or comparison was applied to the
// other project's planned holes, and a suggested program stayed on screen there, where Add put one project's holes into another.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import * as kept from "../src/lib/keptState.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("a result is kept under its own project, and a panel showing that project sees it, also one opened after the run started", async () => {
  let seen;
  function Panel({ project }) { seen = kept.useKeptResult(project, "drill.program"); return null; }
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Panel, { project: "pA" })); });
  await act(async () => { r.update(React.createElement(Panel, { project: "pB" })); });
  await act(async () => { kept.setKept("pA", "drill.program", { holes: 3 }); });
  assert.equal(seen, null, "not shown with the other project");
  await act(async () => { r.update(React.createElement(Panel, { project: "pA" })); });
  assert.deepEqual(seen, { holes: 3 });
  await act(async () => { kept.setKept("pA", "drill.program", { holes: 4 }); });
  assert.deepEqual(seen, { holes: 4 }, "written while shown");
  await act(async () => { r.unmount(); });
});

test("each of the planner's three runs is a job of its project, and writes only once it may deliver", () => {
  const panel = read("components/ProbableGradePanel.jsx"), section = read("components/DrillProgramSection.jsx");
  const between = (s, from, to) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)));
  assert.match(panel, /const newJob = \(ac\) => \(startProjectJob \? startProjectJob\(/);
  for (const [name, body, write] of [
    ["compare", between(panel, "const compare = async", "const prepared = useRef"), "updatePlannedHoles(patches)"],
    ["run", between(panel, "const run = async", "if (!symbols.length)"), "updatePlannedHoles(patches)"],
    ["program", between(section, "const runWith = async", "const namesFor"), "setResult({"],
  ]) {
    assert.match(body, /const job = (newJob\(ac\)|startProjectJob)/, `${name}: a job`);
    const lands = body.indexOf("await landed(job)");
    assert.ok(lands > 0 && lands < body.indexOf(write), `${name}: lands before it writes`);
    // waiting for its tab, a run no longer blocks the planner in the project shown; and a run started meanwhile keeps its own busy state
    assert.ok(body.indexOf("done();") > 0 && body.indexOf("done();") < lands, `${name}: not busy while it waits`);
    assert.match(body, /const done = \(\) => \{ if \(abort\.current !== ac\) return; setBusy\(false\); abort\.current = null; \};/);
    assert.match(body, /job\.end\(\)/, `${name}: ends its job`);
  }
  assert.match(section, /useKeptResult\(projectKey, "drill\.program"\)/);
  assert.match(panel, /useKeptResult\(projectKey, "drill\.note"\)/);
});
