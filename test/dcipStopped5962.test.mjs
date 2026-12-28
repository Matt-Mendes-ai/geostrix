// TASKS.csv #5962 — Invert that does not start says why beside itself (it was said over the cards, out of sight at the foot of the panel): a list ticked off as each is
// answered, each line leading to its box, the first box taken by the keyboard at once. The elevation leads to Place. Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const runs = [];
globalThis.__engine = (request, o) => runs.push({ request, done: o.onDone });
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine(request, o); return globalThis.__refuse ? { ok: false, error: globalThis.__refuse } : { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };
const B = await buildStore([`export { default as Dcip } from "./src/components/DcipPanel.jsx"; export { default as Dcip3d } from "./src/components/Dcip3dPanel.jsx";`, `export { keptIn, scopeOf } from "./src/lib/keptState.js";`].join("\n"), { plugins: [fake] });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

const N = 12, file = { name: "syn.csv", headers: ["A", "B", "M", "N", "Rho", "Mx"], rows: Array.from({ length: N }, (_, i) => ({ A: String(i * 25), B: String(i * 25 + 25), M: String(i * 25 + 50), N: String(i * 25 + 75), Rho: String(98 + (i % 5)), Mx: "5" })) };

test("no terrain and no uncertainties: said beside Invert, each line leads to its box, and the run starts once they are filled", async () => {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  const kept = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  kept.set("dcip.file", file); kept.set("dcip.mapping", { a: "A", b: "B", m: "M", n: "N", rho: "Rho", ip: "Mx" });
  kept.set("dcip.line", { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "", scale: "", stations: null });
  kept.set("dcip.opts", { cell: "10", depth: "60", pct: "", floor: "", ipPct: "", ipFloor: "", maxIter: 20, voxObserved: false });
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  const pane = () => v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props, list = () => v.root.findAll((n) => n.type === "div" && n.props["data-stopped"] === "")[0], lines = (done = false) => (list() ? list().findAll((n) => n.type === "button" && !!n.props["data-done"] === done).map(words) : []);
  const type = async (label, value) => { v.root.find((n) => n.type?.name === "NumberInput" && n.props["aria-label"] === label).props.onChange(value); await wait(20); };
  const part = (id) => v.root.find((n) => n.type === "div" && n.props["data-line-part"] === id).props;
  assert.equal(lines().length, 0, "nothing is said before Invert is pressed");
  pane().action.onClick(); await until(() => lines().length, "the reasons");
  assert.equal(runs.length, 0);
  assert.equal(list().props.role, "alert", "read out to a screen reader");
  assert.equal(lines().length, 3);
  assert.match(lines()[0], /resistivity uncertainty/); assert.match(lines()[1], /chargeability uncertainty/); assert.match(lines()[2], /flat ground elevation/);
  assert.ok(!pane().message, "not over the cards as well");
  // the list stands right over the button: after the cards and Fine-tune, before the action
  const html = words(v.root.children); assert.ok(html.indexOf("Enter the resistivity uncertainty") > html.indexOf("Fine-tune"), "beside Invert");
  // the elevation leads to Place
  assert.equal(part("place").hidden, true);
  list().findAll((n) => n.type === "button")[2].props.onClick(); await wait(20);
  assert.equal(part("place").hidden, false);
  // each answer ticks its line; the lines stay (gone, they moved the button from under a click made straight from the box) until Invert is pressed, and starts
  await type("Flat ground (m)", 100); assert.equal(lines().length, 2);
  await type("Resistivity uncertainty percent", 5); assert.equal(lines().length, 1);
  await type("Chargeability uncertainty percent", 5); assert.deepEqual([lines().length, lines(true).length], [0, 3]);
  pane().action.onClick(); await until(() => runs.length === 1, "the run"); await wait(20); assert.equal(list(), undefined);
  // emptied again after that: silent until Invert is pressed again
  await type("Resistivity uncertainty percent", null); assert.equal(lines().length, 0);
});

test("an engine that refuses to start is said beside Invert too", async () => {
  const v = await mount(B), kept = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  kept.set("dcip.file", file); kept.set("dcip.mapping", { a: "A", b: "B", m: "M", n: "N", rho: "Rho" });
  kept.set("dcip.line", { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null });
  kept.set("dcip.opts", { cell: "10", depth: "60", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20, voxObserved: false });
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  globalThis.__refuse = "Another inversion is running.";
  v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props.action.onClick();
  const list = () => v.root.findAll((n) => n.type === "div" && n.props["data-stopped"] === "")[0];
  await until(list, "the refusal"); globalThis.__refuse = null;
  assert.match(words(list()), /Another inversion is running\./);
});
