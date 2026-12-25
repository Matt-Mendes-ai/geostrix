// TASKS.csv #5486 — a mine-design pane's result and run belong to the project they were made for: another project tab showed the first
// one's zones, and 'Add the zones' put them into it. The real store and pane; the worker is a stand-in run when the test says.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

const runs = [];
globalThis.__run = (work) => {
  let done;
  const run = { cancelled: false, promise: new Promise((r) => { done = r; }), go: () => done(work()), cancel() { run.cancelled = true; done({ cancelled: true }); } };
  runs.push(run);
  return run;
};
const fake = { name: "fake-workers", setup(b) {
  b.onResolve({ filter: /undrilledZonesClient\.js$/ }, () => ({ path: "zones", namespace: "fake" }));
  b.onResolve({ filter: /stopeOutlinesClient\.js$/ }, () => ({ path: "stopes", namespace: "fake" }));
  b.onLoad({ filter: /^stopes$/, namespace: "fake" }, () => ({ resolveDir: "./src/lib", loader: "js",
    contents: `import { stopeOutlines } from "./stopeOutlines.js"; export const runStopeOutlinesAsync = (model, opts) => globalThis.__run(() => stopeOutlines(model, opts));` }));
  b.onLoad({ filter: /^zones$/, namespace: "fake" }, () => ({ resolveDir: "./src/lib", loader: "js",
    contents: `import { undrilledZones } from "./undrilledZones.js"; export const runUndrilledZonesAsync = (args) => globalThis.__run(() => undrilledZones({ ...args, groundAt: null }));` }));
} };
const B = await buildStore(`export { default as Zones } from "./src/components/UndrilledZonesPane.jsx"; export { default as Stopes } from "./src/components/StopesPane.jsx"; export { scopeOf } from "./src/lib/keptState.js";`, { plugins: [fake] });

// a closed box 200 x 200 x 100 m under the collar
const corners = [[0, 0, -100], [200, 0, -100], [200, 200, -100], [0, 200, -100], [0, 0, 0], [200, 0, 0], [200, 200, 0], [0, 200, 0]];
const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const solid = { id: "box", name: "Box", positions: corners.flat(), indices: faces.flat() };

// a fixed wait was too short on a busy computer (2026-12-25)
const until = async (ok) => { await wait(); for (let i = 0; i < 100 && !ok(); i++) await wait(100); };

async function twoProjects() {
  const v = await mount(B);
  const added = [];
  const hole = (id) => ({ hole_id: id, x: 20, y: 20, z: 0, length: 100 });
  v.s.setCollars([hole("H1")]);
  await wait(200);
  const A = v.tab(), Bt = await v.newTab();
  v.s.setCollars([hole("H2")]);
  await wait(200);
  await v.show(A);
  globalThis.document ??= { activeElement: null, body: {} }; // the pane's header reads it
  const open = () => v.put((s) => React.createElement(B.Zones, { key: B.scopeOf(s.getProjectToken()), solids: [solid], onAdd: (x) => added.push(x) }));
  open();
  await wait();
  const pane = () => v.root.find((n) => n.props?.id === "undrilled" && n.props.action).props;
  const find = async () => {
    const unit = () => v.root.find((n) => n.type === "select" && n.props.value !== undefined).props, before = runs.length;
    unit().onChange({ target: { value: "box" } });
    await until(() => unit().value === "box");
    pane().action.onClick();
    await until(() => runs.length > before && busy());
  };
  const busy = () => pane().action.label === "Measuring…";
  const shown = () => !!pane().result.body;
  return { v, A, Bt, added, open, pane, find, busy, shown, show: async (id) => { await v.show(id); await wait(); } };
}

test("a run started in one project goes on, is not shown in the next one, and its result is there when it is shown again", async () => {
  runs.length = 0;
  const t = await twoProjects();
  await t.find();
  assert.equal(t.v.s.runningJobs().length, 1, "named to a change of language (#5465), which asks before it mounts the app again");
  assert.equal(t.busy(), true);
  await t.show(t.Bt);
  assert.equal(t.busy(), false);
  assert.equal(t.shown(), false);
  assert.equal(runs[0].cancelled, false, "another project does not stop the run");
  runs[0].go();
  await wait(100);
  assert.equal(t.shown(), false, "not in the other project");
  await t.show(t.A);
  assert.equal(t.shown(), true);
  assert.equal(t.busy(), false);
});

test("a result of one project is not offered in another, and is kept for its own", async () => {
  runs.length = 0;
  const t = await twoProjects();
  await t.find();
  runs[0].go();
  await wait(100);
  assert.equal(t.shown(), true);
  await t.show(t.Bt);
  assert.equal(t.shown(), false);
  await t.show(t.A);
  assert.equal(t.shown(), true);
});

test("closing the pane stops its run, as before", async () => {
  runs.length = 0;
  const t = await twoProjects();
  await t.find();
  t.v.put(null);
  await wait();
  assert.equal(runs[0].cancelled, true);
  t.open();
  await wait();
  assert.equal(t.busy(), false);
});

test("closing the project stops its run", async () => {
  runs.length = 0;
  const t = await twoProjects();
  await t.find();
  await t.show(t.Bt);
  await t.v.s.closeWorkspaceTab(t.A);
  await wait(200);
  assert.equal(runs[0].cancelled, true);
});

// every element of a step's body, also the ones not on screen
const all = (node, out = []) => { if (Array.isArray(node)) node.forEach((n) => all(n, out)); else if (node?.props) { out.push(node); all(node.props.children, out); } return out; };

test("stopes: a run and its result stay with their project", async () => {
  runs.length = 0;
  const v = await mount(B);
  const cells = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) cells.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: -45 + 10 * k, dx: 10, dy: 10, dz: 10, value: 2 });
  const model = () => ({ id: "m1", name: "Au_ppm", property: "Au_ppm", unit: "ppm", cells });
  v.s.addVoxelModel(model());
  await wait(200);
  const A = v.tab(), Bt = await v.newTab();
  v.s.addVoxelModel(model());
  await wait(200);
  await v.show(A);
  globalThis.document ??= { activeElement: null, body: {} };
  v.put((s) => React.createElement(B.Stopes, { key: B.scopeOf(s.getProjectToken()), onAdd: () => "solid1" }));
  await wait();
  const pane = () => v.root.find((n) => n.props?.id === "stopes" && n.props.action).props;
  for (const [label, value] of [["Cut-off", 1], ["Level interval", 20], ["Density", 2.7]]) {
    const found = pane().steps.flatMap((st) => all(st.body)).find((n) => n.type === "label" && all(n.props.children).some((c) => c.props.onChange) && [n.props.children].flat()[0]?.startsWith?.(label));
    all(found.props.children).find((c) => c.props.onChange).props.onChange(value);
    await wait();
  }
  pane().action.onClick();
  await wait(100);
  assert.equal(runs.length, 1, "the run started");
  await v.show(Bt);
  await wait();
  assert.equal(pane().result.body || null, null);
  assert.equal(pane().action.label, "Outline the stopes", "not busy with the other project's run");
  assert.equal(runs[0].cancelled, false);
  runs[0].go();
  await wait(200);
  assert.equal(pane().result.body || null, null, "not in the other project");
  await v.show(A);
  await wait(100);
  assert.ok(pane().result.body, "there in its own");
  assert.equal(pane().action.label, "Outline the stopes");
});

test("ViewerModule keys the pane by its project", () => {
  const viewer = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(viewer, /<UndrilledZonesPane key=\{scopeOf\(getProjectToken\(\)\)\} /);
  assert.match(viewer, /<StopesPane key=\{scopeOf\(getProjectToken\(\)\)\} /);
});
