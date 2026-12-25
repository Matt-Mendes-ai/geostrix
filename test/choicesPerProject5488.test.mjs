// TASKS.csv #5488 — choices made in one project were held in module variables, so the next project started with them: how unsampled metres
// are read (it drives estimates), the grade × thickness circles on the plan, the Predictive run history, a source CRS, the cut-off of
// 'holes that stopped in ore' and the design drawing settings. The real store and two project tabs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, until, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore([
  `export * as choices from "./src/lib/unsampledChoices.js";`,
  `export * as planGt from "./src/lib/planGt.js";`,
  `export * as runs from "./src/lib/geomlRun.js";`,
  `export { default as EndInOre } from "./src/components/EndInOreList.jsx";`,
].join("\n"));

// the harness's window drops events; the plan's GT is told by one
const events = new EventTarget();
for (const m of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[m] = events[m].bind(events);
async function twoProjects() {
  const v = await mount(B);
  v.s.setProjectName("Alpha");
  await wait(150);
  const A = v.tab(), Bt = await v.newTab();
  await v.show(A);
  return { v, A, Bt, show: async (id) => { await v.show(id); await wait(); } };
}

test("how unsampled metres are read is chosen per project", async () => {
  const { A, Bt, show } = await twoProjects();
  B.choices.setUnsampledChoice("gradeShell", "Au", { mode: "barren", value: 0.001 });
  B.choices.setUnsampledChoice("gradeShell", "Zn", { mode: "unknown" });
  await show(Bt);
  assert.equal(B.choices.getUnsampledChoice("gradeShell", "Au"), null);
  assert.ok(!B.choices.lastUnknown.get("gradeShell"));
  B.choices.setUnsampledChoice("gradeShell", "Au", { mode: "unknown" });
  await show(A);
  assert.deepEqual(B.choices.getUnsampledChoice("gradeShell", "Au"), { mode: "barren", value: 0.001 });
  assert.equal(B.choices.lastUnknown.get("gradeShell"), true);
});

test("grade × thickness in plan is drawn on its own project's plan only", async () => {
  const { v, A, Bt, show } = await twoProjects();
  let seen;
  const Plan = () => { seen = B.planGt.usePlanGt(); return null; };
  v.put(() => React.createElement(Plan));
  await until(() => seen === null, "the plan"); // #5708: until it is drawn, not a fixed time (60 ms was too short in a full run)
  B.planGt.showGtOnPlan({ symbol: "Au", holes: [{ hole_id: "H1", gt: 1 }] });
  await until(() => seen?.symbol === "Au", "the circles");
  await show(Bt);
  await until(() => seen === null, "the other project's plan, without them");
  await show(A);
  await until(() => seen?.symbol === "Au", "the circles again");
  B.planGt.showGtOnPlan(null);
  await until(() => seen === null, "the plan without circles");
});

test("#5708 grade × thickness sent while the plan is just opening is drawn too", async () => { // between the first draw and the start of listening the message was lost, and the plan stayed without circles
  const { v } = await twoProjects();
  let seen, sent = false;
  const Plan = () => { seen = B.planGt.usePlanGt(); return null; };
  const Early = () => { React.useLayoutEffect(() => { sent = true; B.planGt.showGtOnPlan({ symbol: "Zn", holes: [{ hole_id: "H1", gt: 1 }] }); }, []); return null; };
  v.put(() => React.createElement(React.Fragment, null, React.createElement(Plan), React.createElement(Early)));
  await until(() => sent, "the message");
  await until(() => seen?.symbol === "Zn", "the circles");
  B.planGt.showGtOnPlan(null);
});

test("a Predictive run is listed in the project it was started in", async () => {
  const { A, Bt, show } = await twoProjects();
  B.runs.beginRun("run", new AbortController());
  await show(Bt);
  B.runs.endRun({ id: "r1" });
  assert.deepEqual(B.runs.getRunHistory(), []);
  assert.equal(B.runs.getRunHistory(), B.runs.getRunHistory(), "one array until it changes");
  await show(A);
  assert.deepEqual(B.runs.getRunHistory().map((r) => r.id), ["r1"]);
});

test("'holes that stopped in ore' keeps its cut-off per project", async () => {
  const { v, A, Bt, show } = await twoProjects();
  const props = { assays: [], elements: [{ symbol: "Au" }, { symbol: "Cu" }], units: {}, traces: new Map(), collars: [], survey: [], sel: {}, pBtn: {}, note: {} };
  v.put(() => React.createElement(B.EndInOre, props));
  await wait();
  const input = () => v.root.find((n) => n.props?.["aria-label"] === "Cut-off of the last sample" && n.props.onChange);
  const element = () => v.root.find((n) => n.type === "select" && n.props["aria-label"] === "Element");
  input().props.onChange(2);
  element().props.onChange({ target: { value: "Cu" } });
  await wait();
  await show(Bt);
  assert.equal(input().props.value, "");
  assert.equal(element().props.value, "Au");
  await show(A);
  assert.equal(String(input().props.value), "2");
  assert.equal(element().props.value, "Cu");
});

test("a reprojection keeps the project's choices: the same unsampled reading, and nothing moves in another tab", async () => {
  const { v, A, Bt, show } = await twoProjects();
  await show(Bt);
  B.choices.setUnsampledChoice("gradeShell", "Au", { mode: "unknown" });
  await show(A);
  v.s.setCollars([{ hole_id: "H1", x: 500000, y: 6200000, z: 0, length: 100 }]);
  v.s.setEpsg(26909);
  await wait(200);
  B.choices.setUnsampledChoice("gradeShell", "Au", { mode: "barren", value: 0.001 });
  B.runs.beginRun("run", new AbortController());
  B.runs.endRun({ id: "kept" });
  B.planGt.showGtOnPlan({ symbol: "Au", holes: [{ hole_id: "H1", x: 500000, y: 6200000, gt: 1 }] });
  const key = () => v.s.getProjectToken().key;
  const before = key();
  await v.s.reprojectProjectTo(32609);
  await wait(200);
  assert.notEqual(key(), before, "a reprojection issues a new key");
  assert.deepEqual(B.choices.getUnsampledChoice("gradeShell", "Au"), { mode: "barren", value: 0.001 });
  assert.deepEqual(B.runs.getRunHistory().map((r) => r.id), ["kept"]);
  const again = key(); // one object moved into the project CRS does the same
  await v.s.reprojectObjectTo({ kind: "drillholes" }, 26909);
  await wait(200);
  assert.notEqual(key(), again);
  assert.deepEqual(B.choices.getUnsampledChoice("gradeShell", "Au"), { mode: "barren", value: 0.001 });
  await show(Bt);
  assert.deepEqual(B.choices.getUnsampledChoice("gradeShell", "Au"), { mode: "unknown" });
  assert.deepEqual(B.runs.getRunHistory(), []);
});

test("the source CRS and the design settings are kept per project, and the design panes are keyed by it", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(src("modules/GeophysicsModule.jsx"), /useKeptState\(shownScope\(\), "geophys\.sourceEpsg", ""\)/);
  assert.match(src("modules/RasterModule.jsx"), /useKeptState\(shownScope\(\), "raster\.sourceEpsg", ""\)/);
  assert.match(src("components/DesignLinesPane.jsx"), /shownObject\("designLines\.next"/);
  assert.match(src("components/DesignLinesPane.jsx"), /shownObject\("designLines\.toTarget"/);
  assert.match(src("components/DesignStringsPane.jsx"), /shownObject\("designStrings\.draw"/);
  const viewer = src("modules/ViewerModule.jsx");
  assert.match(viewer, /<DesignLinesPane key=\{shownScope\(\)\} /);
  assert.match(viewer, /<DesignStringsPane key=\{shownScope\(\)\} /);
});
