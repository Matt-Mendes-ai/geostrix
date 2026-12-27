// TASKS.csv #5917 — the grade-tonnage curve is drawn at the width it has. One that went away (no block at any cut-off) and came back was a new box nobody measured: it kept
// the old width when the window changed. Made-up blocks; the test tells the size.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import TestRenderer from "react-test-renderer";
import { loadWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";

const { default: GradeTonnageModal } = await loadWindow("GradeTonnageModal.jsx");
test.afterEach(closeWindows);

const watched = new Set();
globalThis.ResizeObserver = class { constructor(fn) { this.fn = fn; this.on = new Set(); } observe(n) { this.on.add(n); watched.add(this); this.fn(); } disconnect() { this.on.clear(); watched.delete(this); } };
const cells = Array.from({ length: 20 }, (_, i) => ({ x: 500000 + i * 10, y: 6200000, z: 100, dx: 10, dy: 10, dz: 10, value: i / 4 }));

async function open() {
  watched.clear();
  let boxes = 0, plot = 0, wide = 700; // plot: the box the curve on screen is in
  globalThis.__toolStore ??= { s: {}, l: new Set() }; globalThis.__toolStore.s = { layers: {}, customLayers: [], generatedSurfaces: [], collars: [], survey: [], voxelModels: [], project: {} };
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(GradeTonnageModal, { model: { id: "m", name: "Model", cells, params: { element: "Au", unit: "g/t" } }, epsg: 32609, onClose() {} }), { createNodeMock: (e) => ({ box: e.props.style?.flex === "1.3 1 400px" ? (plot = ++boxes) : ++boxes, closest: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, get clientWidth() { return wide; } }) }); });
  await wait();
  const one = (f) => r.root.findAll(f)[0];
  const cut = async (value) => { await TestRenderer.act(async () => { one((n) => n.type === "input" && n.props["aria-label"] === "Cut-offs, separated by commas").props.onChange({ target: { value } }); }); await wait(); };
  const width = () => { const svg = one((n) => n.type === "svg" && n.props["aria-label"] === "Grade-tonnage curve"); return svg ? Number(svg.props.viewBox.split(" ")[2]) : null; };
  const resize = async (w) => { wide = w; await TestRenderer.act(async () => { for (const o of watched) if ([...o.on].some((n) => n.box === plot)) o.fn(); }); };
  return { r, cut, width, resize };
}

test("#5917 the curve follows the window's width, also when it comes back after cut-offs with no block over them", async () => {
  const w = await open();
  assert.equal(w.width(), 700); await w.resize(900); assert.equal(w.width(), 900);
  await w.cut("100, 200"); assert.equal(w.width(), null, "no block at any cut-off: no curve");
  await w.cut("0, 1, 2"); assert.equal(w.width(), 900);
  await w.resize(620); assert.equal(w.width(), 620, "the new box is measured");
  await TestRenderer.act(async () => w.r.unmount()); assert.equal(watched.size, 0);
});

// seen in the built app: "00,000" for 400,000 m³ (the left margin was a fixed 46 px, room for six characters)
test("#5917 the curve's amounts and grades have room beside the plot", async () => {
  const model = (n, k) => ({ id: "m", name: "Model", cells: Array.from({ length: n }, (_, i) => ({ x: 500000 + i * 10, y: 6200000, z: 100, dx: 10, dy: 10, dz: 10, value: (i % 37) * k })), params: { element: "Au", unit: "g/t" } });
  for (const [n, k] of [[400, 0.25], [900, 0.25], [20, 0.25], [400, 1000]]) {
    let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(GradeTonnageModal, { model: model(n, k), epsg: 32609, onClose() {} }), { createNodeMock: () => ({ closest: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, clientWidth: 609 }) }); });
    await wait();
    const svg = r.root.findAll((e) => e.type === "svg" && e.props["aria-label"] === "Grade-tonnage curve")[0], texts = svg.findAll((e) => e.type === "text"), str = (e) => [].concat(e.props.children).join("");
    const left = texts.filter((e) => e.props.textAnchor === "end"), right = texts.filter((e) => e.props.fill === "#c0392b" && e.props.textAnchor !== "middle" && e.props.textAnchor !== "end");
    assert.ok(left.length > 1 && right.length > 1, "both scales are there");
    for (const e of left) assert.ok(e.props.x - 6.6 * str(e).length >= 0, `${str(e)} starts at ${e.props.x - 6.6 * str(e).length}`);
    for (const e of right) assert.ok(e.props.x + 6.6 * str(e).length <= 609, `${str(e)} ends at ${e.props.x + 6.6 * str(e).length}`);
    await TestRenderer.act(async () => r.unmount());
  }
});
