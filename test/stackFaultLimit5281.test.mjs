// TASKS.csv #5281 — the Strat. stack solves at most six faults in one run (GemPy's limit, #3985). A seventh was silently ignored: the
// list still offered it and choosing it did nothing (a fault built as three sheets counts three). At the limit the list is disabled and
// says so, its tooltip says how to get fewer sheets, and the Guide's bulk add says which faults it left out.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MAX_STACK_FAULTS, stackFaultRoom } from "../src/lib/stackFaultLimit.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#5281 the limit: six faults, the room left never below 0", () => {
  assert.equal(MAX_STACK_FAULTS, 6);
  assert.equal(stackFaultRoom([]), 6);
  assert.equal(stackFaultRoom(["a", "b", "c", "d", "e"]), 1);
  assert.equal(stackFaultRoom(["a", "b", "c", "d", "e", "f"]), 0);
  assert.equal(stackFaultRoom(["a", "b", "c", "d", "e", "f", "g"]), 0);
  assert.equal(stackFaultRoom(null), 6);
});

test("#5281 the stack's fault list is disabled at the limit and says why; no bare 6 is left in the two places that add faults", () => {
  const pane = read("src/modules/viewer/panes/StackPane.jsx");
  const sel = pane.slice(pane.indexOf("<select", pane.indexOf("data-stack-faults")), pane.indexOf("</select>", pane.indexOf("data-stack-faults")));
  assert.match(sel, /disabled=\{faultsFull\}/, "the list is disabled at the limit");
  assert.match(sel, /title=\{faultsFull \? tr\("For fewer sheets, raise \\"One sheet when closer than\\" in the Faults pane\."\)/, "its tooltip says why and how to get fewer sheets");
  assert.match(sel, /faultsFull \? tr\("Six faults at most \(each sheet counts\)"\)/, "the list's first line says the limit");
  assert.doesNotMatch(pane, /stackFaults\.length < 6/);
  assert.match(pane, /const faultsFull = stackFaultRoom\(stackFaults\) === 0/);
  const panes = read("src/modules/viewer/ModellingPanes.jsx");
  assert.doesNotMatch(panes, /6 - stackFaults\.length/);
  assert.match(panes, /stackFaultRoom\(stackFaults\)/);
  assert.match(panes, /Six faults at most; not added: \{list\}\./, "the Guide's bulk add says what it left out");
});
