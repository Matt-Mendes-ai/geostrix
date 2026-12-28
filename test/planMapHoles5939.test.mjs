// TASKS.csv #5939 (Codex's usability review of v0.2.47) — Plan map said "every hole" and drew the ones checked in StrixViewer, with the planned holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planMapSays } from "../src/lib/layoutPlanSays.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const holes = Array.from({ length: 66 }, (_, i) => ({ hole_id: `H${i}`, x: i, y: 0, z: 0 })), hide = (n) => Object.fromEntries(holes.slice(0, n).map((c) => [c.hole_id, false]));

test("all checked: every hole, no count; some hidden: how many of how many, on the button's tip and the card", () => {
  const all = planMapSays(holes, {}, []); assert.match(all.title, /drill plan of every hole at/); assert.equal(all.note, null);
  const one = planMapSays(holes, hide(65), []); assert.match(one.title, /drill plan of the 1 of 66 holes checked in StrixViewer\./); assert.doesNotMatch(one.title, /every|planned/); assert.equal(one.note, "1 of 66 holes");
});
test("planned holes are drawn whatever is checked, and it says so", () => {
  assert.match(planMapSays(holes, hide(65), [{ id: "p" }]).title, /the 1 of 66 holes checked in StrixViewer and every planned hole\./);
  assert.match(planMapSays(holes, {}, [{ id: "p" }]).title, /of every hole at/); assert.match(planMapSays([], {}, [{ id: "p" }]).title, /of every hole at/);
});
test("a hidden name with no collar here is not counted", () => assert.equal(planMapSays(holes, { gone: false }, []).note, null));
test("the ribbon and the start card say the same, from what makeSheet draws; Help too", () => {
  const m = read("src/modules/LayoutModule.jsx");
  assert.match(m, /const planSays = planMapSays\(collars, useHoleVisibility\(\), plannedHoles\);/);
  assert.match(m, /label="Plan map" tone="output" [^\n]* title=\{planSays\.title\} onClick=\{\(\) => makeSheet\("plan"\)\}/);
  assert.match(m, /\{ kind: "plan", label: "Plan map", [^\n]* title: planSays\.title, note: planSays\.note,/);
  assert.match(m, /collars: \[\.\.\.checkedOnly\(collars, vis\), \.\.\.plannedAsCollars\(plannedHoles\)\], traces, presets/);
  assert.match(read("src/components/LayoutStartCard.jsx"), /\(s\.disabled \? s\.need : s\.note\)/);
  assert.doesNotMatch(read("src/help/pages/layout.js"), /Plan map draws every hole/);
});
