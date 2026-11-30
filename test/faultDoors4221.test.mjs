// TASKS.csv #4221 (Kendal review) — faults drawn on a section work, but the way in was hidden: the empty Faults pane and the guided card said nothing of drawing,
// Build was off with no reason until a dip was typed, 'Use in the stack' landed on an empty stack with no word, the built fault read 'Fault 1a guess', and a stack
// run named it 'Fault: Fault: Fault 1'. (Counting the picks in a fault-bounded Explicit surface's kept block is not in this commit.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FAULTS } from "../src/modules/viewer/guided/guidedTools.js";
import { guidedCtx } from "../src/modules/viewer/guided/guidedRun.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4221 the guided Faults card names the route for a drawn fault", () => {
  assert.equal(FAULTS.feed(guidedCtx({ layers: {} }, () => [])), "No oriented structure measurements: this card builds a fault from picks with a dip and a dip direction. A fault drawn on a section, or a mapped line, is built in 3D Modelling › Faults.");
});

test("#4221 the Faults pane: a door to draw a section, why Build waits, where Use in the stack went, 'a guess' spaced", () => {
  const b = read("../src/modules/viewer/FaultBuilder.jsx");
  assert.ok(b.includes('{!items.length && <div data-fault-draw="" style={{ ...note, marginTop: 4 }}>{tr("Draw one on a section: Draw a section, click its two ends on the plan, then Fault › Draw fault in the Section window.")} <button type="button" className="gs-btn gs-btn--sm" onClick={() => requestModuleAction("draw-section", {})}>{tr("Draw a section")}</button></div>}'));
  assert.ok(b.includes('const buildWaits = faults.some((f) => f.spec && !f.spec.ok && f.spec.why === "no-orientation") ? tr("Build waits for a dip and dip direction (step 2): points on one line fix no strike.") : tr("Build waits for evidence given to a fault (step 1).");'));
  assert.ok(b.includes("{nOk === 0 && <div style={warn}>{buildWaits}</div>/* #4221 */}"));
  assert.ok(b.includes("title: nOk === 0 ? buildWaits : undefined /* #4221 */"));
  assert.ok(b.includes('setPaneIntent({ pane: "stack", faults: [k] });') && b.indexOf('setPaneIntent({ pane: "stack", faults: [k] });') < b.indexOf('requestModuleAction("open-pane", { pane: "stack" });'), "the intent before the pane opens");
  assert.ok(b.includes('{inStack && <div style={note}>{tr("In the Strat. stack\'s faults: build the stack there.")}</div>}'));
  assert.ok(b.includes('{s.name}{s.params.faultEvidence.guess ? <>{" "}<span'));
  // the stack takes a faults intent on its Faults step (#4033 / #4070)
  const p = read("../src/modules/viewer/ModellingPanes.jsx");
  assert.ok(p.includes('requestStep("stack", "faults");'));
  // the draw-section door is StrixViewer's own action
  assert.ok(read("../src/modules/ViewerModule.jsx").includes('useModuleAction(["import-collars", "draw-section"]'));
});

test("#4221 a stack fault from a built surface has one 'Fault:' in its name", () => {
  const r = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(r.includes("label: `Fault: ${String(s.name).replace(/^Fault:\\s*/i, \"\")}`"));
  assert.equal(`Fault: ${"Fault: Fault 1".replace(/^Fault:\s*/i, "")}`, "Fault: Fault 1");
  assert.equal(`Fault: ${"Fault 1".replace(/^Fault:\s*/i, "")}`, "Fault: Fault 1");
});
