// TASKS.csv #5779 (group 14; Matt's yes of 2026-12-27) — "Plots | 3D view" over Geophysics' main area: the results stay mounted while the live scene is shown, the choice is the
// pane's own and lasts a visit to another tab, new results bring the plots back, and a panel that gives no `view` is as it was.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { default as InResultArea } from "./src/components/InResultArea.jsx";`, { plugins: [{ name: "inline-portal", setup(b) {
  b.onResolve({ filter: /^react-dom$/ }, () => ({ path: "portal", namespace: "fake" }));
  b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({ loader: "js", contents: "export const createPortal = (what) => what; export const flushSync = (f) => f(); export default { createPortal, flushSync };" }));
} }] });
let mounts = 0;
const Plot = () => { React.useEffect(() => { mounts++; }, []); return React.createElement("p", null, "plot"); };

async function area() {
  mounts = 0;
  const v = await mount(B), slot = { dataset: {} };
  const show = async (props) => { v.put(() => (props ? React.createElement(B.InResultArea, { slot, wide: true, ...props }, React.createElement(Plot)) : null)); await wait(); };
  const buttons = () => v.root.findAll((n) => n.type === "button").map((n) => ({ name: n.children.join(""), on: n.props["aria-pressed"], press: async () => { n.props.onClick(); await wait(); } }));
  const plots = () => v.root.findAll((n) => n.type === "p").length;
  return { v, slot, show, buttons, plots };
}

test("the switch: 3D view tells the module, the plots stay mounted, Plots brings them back", async () => {
  const a = await area(), files = ["one.tem"];
  await a.show({ view: "Plots", id: "bhem", of: files, head: "17IZ001" });
  assert.deepEqual(a.buttons().map((b) => [b.name, b.on]), [["Plots", true], ["3D view", false]]);
  assert.equal(a.slot.dataset.view, "plots");
  await a.buttons()[1].press();
  assert.equal(a.slot.dataset.view, "3d");
  assert.deepEqual([a.plots(), mounts], [1, 1], "hidden by the style sheet, not taken down");
  await a.buttons()[0].press();
  assert.deepEqual([a.slot.dataset.view, mounts], ["plots", 1]);
});

test("the choice lasts a visit to another pane or tab, each pane has its own, and new results come up as plots", async () => {
  const a = await area(), run = { chi: 1 };
  await a.show({ view: "Plots", id: "tem", of: run });
  await a.buttons()[1].press();
  await a.show(null);
  assert.equal("view" in a.slot.dataset, false, "nothing left for the next pane's results");
  await a.show({ view: "Plots", id: "bhem", of: ["x"] });
  assert.equal(a.slot.dataset.view, "plots");
  await a.show({ view: "Plots", id: "tem", of: run });
  assert.equal(a.slot.dataset.view, "3d");
  await a.show({ view: "Plots", id: "tem", of: { chi: 2 } });
  assert.equal(a.slot.dataset.view, "plots");
});

test("a pane turns it to the 3D view by raising `scene`: not on mounting, not for 0, and again after Plots", async () => {
  const a = await area(), run = { chi: 1 }, at = async (scene, of = run) => { await a.show({ view: "Points", id: "contacts", of, scene }); return a.slot.dataset.view; };
  assert.equal(await at(3), "plots", "mounted with a count: an old press");
  assert.equal(await at(4), "3d");
  await a.buttons()[0].press();
  assert.equal(a.slot.dataset.view, "plots");
  assert.equal(await at(4), "plots", "a redraw is no press");
  assert.equal(await at(0), "plots");
  assert.equal(await at(1), "3d");
  assert.equal(await at(1, { chi: 2 }), "plots", "a new run comes up as plots");
  assert.equal(await at(2, { chi: 2 }), "3d", "for what is shown now");
  assert.equal(mounts, 1);
});

test("without `view` (the inversion and DC / IP results) there is no switch and the module sees plots", async () => {
  const a = await area();
  await a.show({});
  assert.deepEqual([a.buttons().length, a.plots(), "view" in a.slot.dataset], [0, 1, false]);
  const { root } = a.v, box = root.findAll((n) => n.type === "div" && n.props.style?.maxWidth === 1500);
  assert.equal(box.length, 1);
  assert.deepEqual(box[0].props, { style: { width: "100%", maxWidth: 1500, boxSizing: "border-box", padding: "0 14px 12px" }, children: box[0].props.children });
  for (const f of ["InversionPanel", "DcipPanel"]) assert.match(fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8"), /<InResultArea slot=\{resultSlot\} wide>/, f);
});

test("GeophysicsModule: plots cover the scene, 3D view leaves a strip over it, and an empty project has no switch", () => {
  const g = fs.readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8"), css = fs.readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  assert.match(g, /setResults\(resultSlot\.childElementCount \? resultSlot\.dataset\.view \|\| "plots" : ""\)/);
  assert.match(g, /show3d = scene && results !== "plots", strip = show3d && results === "3d";/);
  assert.match(g, /className="ge-geo-results" ref=\{setResultSlot\} data-scene=\{scene \? "" : undefined\}/);
  assert.match(css, /\.ge-geo-results:not\(\[data-scene\]\) \.ge-view-switch, \.ge-geo-results\[data-scene\]\[data-view="3d"\] \.ge-view-plots \{ display: none; \}/);
});
