// TASKS.csv #5946 — Targeting's Voxel ranges in the new style: one line with two handles in the model's own colours (components/RangeControl.jsx), a row per model that opens. What
// is stored, counted and offered is what it was with two separate sliders. SYNTHETIC models.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { VoxelRangeRow } from "./src/modules/viewer/ViewerPartsLate.jsx"; export { rampOf } from "./src/components/RangeControl.jsx";`);
const cells = (vs) => vs.map((value, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value }));
const model = (o = {}) => ({ id: "m1", name: "Au", property: "Au (g/t)", min: 0, max: 10, cells: cells([0, 1, 2, 5, 9, 10]), visible: true, ...o });

async function row(first, props = {}) {
  const v = await mount(B), sent = [], shells = [];
  let m = first;
  const draw = async () => { v.put(() => React.createElement(B.VoxelRangeRow, { model: m, others: [m], onShell: (x, o) => shells.push(o), ...props, onUpdate: (id, patch) => { sent.push(patch); m = { ...m, ...patch }; draw(); } })); await wait(); };
  await draw();
  const all = (type, f = () => true) => v.root.findAll((n) => n.type === type && f(n.props)), text = (n) => n.children.map((c) => (typeof c === "string" ? c : text(c))).join("");
  const slider = (end) => all("input", (p) => p["data-end"] === end)[0], button = (name) => all("button").find((b) => text(b) === name || b.props["aria-label"]?.startsWith(name) || b.props.title === name);
  const count = () => text(all("div", (p) => p["data-range-count"] === "")[0]);
  return { all, text, slider, button, count, sent, shells, drag: async (end, to) => { slider(end).props.onChange({ target: { value: String(to) } }); await wait(220); } };
}

test("two sliders on one line, each with its own name; the ends store the cells' own extent", async () => {
  const r = await row(model({ max: 9 })); // the colours stop at 9, one cell is 10
  assert.deepEqual(["lo", "hi"].map((e) => [r.slider(e).props["aria-label"], r.slider(e).props["aria-valuetext"]]), [['Lowest value shown of "Au"', "0 g/t"], ['Highest value shown of "Au"', "9 g/t"]]);
  assert.equal(r.count(), "Showing 6 of 6 cell(s)");
  await r.drag("lo", 1.98);
  assert.deepEqual(r.sent.at(-1), { threshold: 1.98 });
  assert.equal(r.count(), "Showing 4 of 6 cell(s)Reset");
  await r.drag("hi", 4.95);
  assert.deepEqual(r.sent.at(-1), { rangeMax: 4.95 });
  await r.drag("hi", 0.9); // never past the other handle
  assert.deepEqual(r.sent.at(-1), { rangeMax: 1.98 });
  r.button("Reset").props.onClick(); await wait();
  assert.deepEqual(r.sent.at(-1), { threshold: 0, rangeMax: 10 }, "the cell above the colours is not hidden");
  assert.equal(r.count(), "Showing 6 of 6 cell(s)");
});

test("a log model keeps its log steps, on the line and in its colours", async () => {
  const m = model({ min: 1, max: 10000, logScale: true, cells: cells([1, 10, 100, 1000, 10000]) }), r = await row(m);
  assert.deepEqual([r.slider("lo").props.min, r.slider("lo").props.max], [0, 4]);
  await r.drag("lo", 2);
  assert.deepEqual(r.sent.at(-1), { threshold: 100 });
  assert.equal(r.count(), "Showing 3 of 5 cell(s)Reset");
  const stops = { stops: [{ value: 0, color: "#000000" }, { value: 10, color: "#ffffff" }] };
  assert.match(B.rampOf(model(stops), (f) => 10 * f), /^#000000, .*, #ffffff$/i);
  assert.match(B.rampOf(model({ ...stops, colorMode: "discrete" }), (f) => 10 * f), /^#000000 0% [\d.]+%, .*100%$/);
});

test("the shell is offered once the range is narrowed, with Largest body only", async () => {
  const r = await row(model());
  assert.equal(r.button("Shell at this range"), undefined);
  await r.drag("lo", 2);
  r.all("input", (p) => p.role === "switch")[0].props.onChange({ target: { checked: true } }); await wait();
  r.button("Shell at this range").props.onClick();
  assert.deepEqual(r.shells, [{ largestOnly: true }]);
});

test("a row per model: the first is open, a narrowed one is open and says 'band', the eye hides", async () => {
  const other = { ...model({ id: "m0", name: "Cu" }), cells: cells([1]).map((c) => ({ ...c, x: 99 })) };
  const shut = await row(model(), { others: [other, model()] });
  assert.equal(shut.all("input").length, 0);
  shut.all("button", (p) => p["aria-expanded"] === false)[0].props.onClick(); await wait();
  assert.equal(shut.all("input").length, 4);
  shut.button("Hide: Au").props.onClick(); await wait();
  assert.deepEqual(shut.sent.at(-1), { visible: false });
  assert.equal(shut.count(), "Hidden: 6 of 6 cell(s) are in the range, but the model is hidden");
  const narrowed = await row(model({ threshold: 5 }), { others: [other, model()] });
  assert.equal(narrowed.all("input").filter((n) => n.props.type === "range").length, 2);
  assert.ok(narrowed.all("span", (p) => p.className === "sp-badge").some((n) => narrowed.text(n) === "band"));
});

test("compact (Geophysics' model card): the control alone, with no row round it", async () => {
  const r = await row(model({ threshold: 5 }), { compact: true, onShell: null });
  assert.equal(r.all("button", (p) => p["aria-expanded"] !== undefined).length, 0);
  assert.equal(r.all("input").length, 4);
  assert.equal(r.button("Shell at this range"), undefined);
});

// asked for by the Block models cards (#5944)
test("gold kept in ppm reads g/t in the boxes, as in the lists; the histogram is there only when its counts are given", async () => {
  const estimate = model({ property: undefined, params: { element: "Au", unit: "ppm" }, stops: [{ value: 0, color: "#000000" }, { value: 10, color: "#ffffff" }] }), plain = await row(estimate);
  assert.equal(plain.slider("hi").props["aria-valuetext"], "10 g/t");
  assert.equal((await row({ ...estimate, params: { element: "Cu", unit: "ppm" } })).slider("hi").props["aria-valuetext"], "10 ppm");
  assert.equal(plain.all("svg", (p) => p.className === "tl-range-bins").length, 0);
  const r = await row({ ...estimate, threshold: 5 }, { bins: [40, 20, 0, 10] }), bars = r.all("rect").map((n) => [n.props.height, n.props.style.fill]);
  assert.deepEqual(bars.map((b) => b[0]), [100, 50, 0, 25]);
  assert.deepEqual(bars.map((b) => b[1] === "var(--color-border)"), [true, true, false, false], "grey outside the range");
});
