// TASKS.csv #5119 (GS-456), #5120 (GS-457), #5121 (GS-458), #5123 (GS-460) and #5136 (GS-473) — what the Drill program section keeps of
// its inputs and how it reads a saved program back. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveTarget, resolveRunPads, parseDips, scenarioOf, scenarioChanges } from "../src/lib/drillPlanner/programInputs.js";
import { candidateHoles, padsFromCollars } from "../src/lib/drillPlanner/program.js";

const section = readFileSync(new URL("../src/components/DrillProgramSection.jsx", import.meta.url), "utf8");

test("#5119: the target is the surface's id; a second surface with the same name is not the first, and a gone one is an error", () => {
  const closed = [{ id: "s1", name: "Body" }, { id: "s2", name: "Body" }, { id: "s3", name: "Zone" }];
  assert.equal(resolveTarget(closed, { targetId: "s2", target: "Body" }).surface.id, "s2", "the second Body, not the first");
  assert.equal(resolveTarget(closed, { targetId: "s9", target: "Body" }).error, "missing", "a stale id never becomes an unrestricted search");
  assert.equal(resolveTarget(closed, { targetId: null, target: null }).surface, null, "no target: anywhere the model reaches");
  // an older record kept only the name: one surface with it is read back, two must be told apart
  assert.equal(resolveTarget(closed, { target: "Zone" }).surface.id, "s3");
  assert.equal(resolveTarget(closed, { target: "Body" }).error, "ambiguous");
  assert.equal(resolveTarget(closed, { target: "Gone" }).error, "missing");
  // the section saves and uses the id
  assert.match(section, /targetId:/);
  assert.match(section, /resolveTarget\(/);
  assert.doesNotMatch(section, /closed\.find\(\(s\) => s\.name === inp\.target\)/);
});

test("#5120: an unticked drilled pad within 10 m of a selected new pad is not brought back; each saved pad takes one pad of its kind", () => {
  const drilled = padsFromCollars([{ hole_id: "D1", x: 0, y: 0, z: 100 }, { hole_id: "D2", x: 100, y: 0, z: 100 }]);
  const fresh = [{ id: "new:1", n: 1, x: 5, y: 0, z: 100, holes: [], isNew: true }];
  // only the new pad at X=5 ticked
  const saved = [{ x: 5, y: 0, z: 100, isNew: true }];
  const r = resolveRunPads(saved, fresh, drilled, fresh);
  assert.deepEqual(r.pads.map((p) => p.id), ["new:1"], "not pad:1 at X=0");
  // an older record (no kind kept): the new pad is told by the new pads it kept
  assert.deepEqual(resolveRunPads([{ x: 5, y: 0, z: 100 }], fresh, drilled, fresh).pads.map((p) => p.id), ["new:1"]);
  // the drilled pad ticked, the new one not
  assert.deepEqual(resolveRunPads([{ x: 0, y: 0, z: 100, isNew: false }], fresh, drilled, fresh).pads.map((p) => p.id), ["pad:1"]);
  // one to one: two saved pads at the same place do not both take the one pad there
  const two = resolveRunPads([{ x: 0, y: 0, z: 100, isNew: false }, { x: 1, y: 0, z: 100, isNew: false }], [], drilled, []);
  assert.equal(two.pads.length, 1); assert.equal(two.missing, 1);
  assert.match(section, /resolveRunPads\(/);
});

test("#5121: four azimuths of a vertical hole are one candidate; an inclined fan keeps its distinct traces", () => {
  const pads = [{ id: "pad:1", x: 0, y: 0, z: 100, holes: ["H"], isNew: false }];
  const vert = candidateHoles(pads, { azimuths: [0, 90, 180, 270], dips: [-90], maxLength: 10 });
  assert.equal(vert.candidates.length, 1);
  const fan = candidateHoles(pads, { azimuths: [0, 90, 180, 270], dips: [-60], maxLength: 10 });
  assert.equal(fan.candidates.length, 4);
  const mixed = candidateHoles(pads, { azimuths: [0, 90, 180, 270], dips: [-60, -90], maxLength: 10 });
  assert.equal(mixed.candidates.length, 5);
  assert.equal(mixed.capped, false);
});

test("#5136: a typed dip list is used as typed or refused, never swapped for the default fan", () => {
  assert.deepEqual(parseDips("-55, -70").dips, [-55, -70]);
  const pos = parseDips("60");
  assert.deepEqual(pos.dips, []); assert.deepEqual(pos.bad, ["60"]); assert.equal(pos.blank, false);
  const mixed = parseDips("-50 60 abc -95");
  assert.deepEqual(mixed.dips, [-50]); assert.deepEqual(mixed.bad, ["60", "abc", "-95"]);
  assert.equal(parseDips("  ").blank, true, "a blank list is the default fan, shown as the field's placeholder");
  assert.deepEqual(parseDips("-62,5").bad, ["5"], "a decimal comma is two numbers, and the second is refused");
  assert.deepEqual(parseDips("-62.5").dips, [-62.5]);
  assert.match(section, /parseDips\(/);
});

test("#5123: a re-run says what differs from the scenario a program was made with", () => {
  const rules = { cutoff: 0.5, minLength: 4, maxInternalDilution: 2 };
  const was = scenarioOf({ id: "fit:Au", element: "Au" }, "g/t", 2, rules, "minimumCurvature");
  assert.deepEqual(scenarioChanges(was, scenarioOf({ id: "fit:Au", element: "Au" }, "g/t", 2, rules, "minimumCurvature")), []);
  assert.deepEqual(scenarioChanges(was, scenarioOf({ id: "fit:Cu", element: "Cu" }, "%", 2, { ...rules, cutoff: 0.2 })), ["element", "unit", "cutoff"]);
  assert.deepEqual(scenarioChanges(was, scenarioOf({ id: "est:1", element: "Au" }, "g/t", 3, { ...rules, minLength: 6 })), ["source", "step", "minLength"]);
  assert.deepEqual(scenarioChanges(was, scenarioOf({ id: "fit:Au", element: "Au" }, "g/t", 2, rules, "tangential")), ["method"]);
  assert.deepEqual(scenarioChanges(null, was), [], "a program saved before it kept the scenario has nothing to compare");
  assert.match(section, /scenarioChanges\(/);
});
