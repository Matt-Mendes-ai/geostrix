// TASKS.csv #5483 — work that was lost when its pane was mounted again (a language change, another tab): the structure pass and the deciding
// hole (run, progress and result), the DC / IP merge, offline tiles and the point-survey columns picked; a Layout export is asked about.
// The real store and panes; the engine, the planner and the structural record are stand-ins.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

const runs = [];
globalThis.__run = (args) => new Promise((done) => runs.push({ args, done }));
const names = (f) => [...fs.readFileSync(new URL(f, import.meta.url), "utf8").matchAll(/^export (?:async )?(?:const|let|function) (\w+)/gm)].map((m) => m[1]);
const fakes = {
  desktopJobs: names("../src/lib/desktopJobs.js").map((n) => (n === "runStructfitJob" ? `export const ${n} = (request, o) => globalThis.__run(o);` : `export const ${n} = async () => ({ ok: false });`)).join("\n"),
  structFit: `
    export const movableSurfaces = () => [{ name: "Top", points: [{ index: 0 }] }];
    export const propertyUnits = () => [];
    export const modelProblem = (r) => (r ? null : "No model run yet.");
    export const buildStructfitRequest = () => ({ request: {} });
    export const buildFitRequest = buildStructfitRequest;
    export const resultRows = () => [];
    export const fitRows = resultRows, everyNth = resultRows, verdictPoints = resultRows;
    export const recordIsFull = () => true, recordWithFit = (r) => r, fitPointsCsv = () => "", FIT_STOPPED = {}, MAX_FIT_POINTS = 10;`,
  drillPlannerClient: names("../src/lib/drillPlanner/drillPlannerClient.js").map((n) => (n === "runPlanner" ? `export const ${n} = (job, o) => globalThis.__run(o);` : `export const ${n} = async () => [];`)).join("\n"),
  interpretations: names("../src/lib/interpretations.js").map((n) => (n === "unitBlockOf" ? `export const ${n} = () => ({});` : `export const ${n} = () => [];`)).join("\n"),
};
const fake = { name: "fakes", setup(b) {
  b.onResolve({ filter: /(desktopJobs|structFit|drillPlannerClient)\.js$/ }, (a) => ({ path: a.path.match(/(\w+)\.js$/)[1], namespace: "fake" }));
  b.onResolve({ filter: /interpretations\.js$/ }, (a) => (/PlannedHoleDeciding/.test(a.importer) ? { path: "interpretations", namespace: "fake" } : undefined));
  b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ loader: "js", contents: fakes[a.path] }));
} };
const B = await buildStore([
  `export { default as StructFit } from "./src/components/StructFitPanel.jsx";`,
  `export { default as Deciding } from "./src/components/PlannedHoleDeciding.jsx";`,
  `export { scopeOf } from "./src/lib/keptState.js";`,
].join("\n"), { plugins: [fake] });

async function twoProjects(make) {
  const v = await mount(B);
  v.s.setProjectName("Alpha");
  await wait(200);
  const A = v.tab(), Bt = await v.newTab();
  await v.show(A);
  globalThis.document ??= { activeElement: null, body: {} };
  const open = async () => { v.put((s) => React.createElement(React.Fragment, { key: s.activeTabId }, make(s))); await wait(); };
  return { v, open, away: async () => { await v.show(Bt); await wait(); }, back: async () => { await v.show(A); await wait(); } };
}
const said = (v) => v.root.findAll((n) => typeof n.type === "string" && /^(status|alert)$/.test(n.props.role || "")).flatMap((n) => n.children).filter((c) => typeof c === "string").join(" ");
const buttons = (v, label) => v.root.findAll((n) => n.type === "button" && n.children.join("") === label);

test("the structure pass keeps its progress and Cancel across a remount, and says how it ended in its own project", async () => {
  runs.length = 0;
  const t = await twoProjects((s) => React.createElement(B.StructFit, { method: "grav", unit: "mGal", keptScope: B.scopeOf(s.getProjectToken()), prepareForward: () => ({ request: {} }), unc: {}, setUnc: () => {}, ui: {} }));
  t.v.s.setLastImplicitRequest({ tool: "syn", surfaces: [] });
  await wait();
  await t.open();
  const find = () => buttons(t.v, "Test the points").concat(buttons(t.v, "Test again")) /* #5779 */;
  find()[0].props.onClick();
  await wait();
  assert.equal(runs.length, 1, said(t.v) || "the run started");
  await t.away();
  assert.equal(buttons(t.v, "Cancel").length, 0, "the other project has no run");
  await t.back();
  assert.equal(find().length, 0, "it cannot be started a second time");
  buttons(t.v, "Cancel")[0].props.onClick();
  assert.equal(runs[0].args.signal.aborted, true, "Cancel still reaches the run");
  await t.away();
  runs[0].done({ ok: true, data: { points: [1, 2], seconds: 3 } });
  await wait();
  assert.doesNotMatch(said(t.v), /Tested 2/);
  await t.back();
  assert.match(said(t.v), /Tested 2 point/);
  assert.equal(find().length, 1);
});

test("the deciding hole's result is there after a remount, in its own project", async () => {
  runs.length = 0;
  const collars = [{ hole_id: "H1", x: 0, y: 0, z: 0, length: 100 }];
  const t = await twoProjects(() => React.createElement(B.Deciding, { collars }));
  t.v.s.setInterpretations?.({ list: [{ id: "a", name: "One" }, { id: "b", name: "Two" }] });
  await wait(100);
  await t.open();
  const find = () => buttons(t.v, "Find");
  assert.equal(find().length, 1, "two interpretations to tell apart");
  find()[0].props.onClick();
  await wait();
  assert.equal(runs.length, 1, said(t.v) || "the run started");
  await t.away();
  await t.back();
  assert.equal(find().length, 0, "still running");
  assert.equal(buttons(t.v, "Cancel").length, 1);
  await t.away();
  runs[0].done({ rows: [], none: "same" });
  await wait();
  await t.back();
  assert.equal(find().length, 1);
  assert.match(said(t.v), /No hole tells these two models apart/, "its result");
});

test("the merge, the offline tiles and the picked columns are kept, and a Layout export is a named task", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const merge = src("components/DcipMergePanel.jsx");
  for (const k of ["busy", "msg"]) assert.match(merge, new RegExp(`useKeptPane\\(scope, "dcipMerge\\.${k}"`));
  assert.match(merge, /keptRef\(scope, "dcipMerge\.abort"\)/);
  assert.match(src("components/BasemapView.jsx"), /useKeptPane\("app", "basemap\.offline", false\)/);
  assert.match(src("components/BasemapView.jsx"), /finally \{[^}]*setOfflineDownloading\(false\)/);
  assert.match(src("modules/GeophysicsModule.jsx"), /useKeptPane\(shownScope\(\), "geophys\.xyzPending", null\)/);
  assert.match(src("modules/GeophysicsModule.jsx"), /keptRef\(shownScope\(\), "geophys\.stream"\)/);
  assert.match(src("modules/LayoutModule.jsx"), /startProjectJob\?\.\(\{ label: tr\("Layout export"\) \}\)/);
});
