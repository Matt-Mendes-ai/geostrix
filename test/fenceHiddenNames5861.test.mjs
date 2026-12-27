// TASKS.csv #5861 — the Fence draws at most three names where collars are close (#2327); the rest were left out without a word. A chip now counts them.
import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { hiddenNameCount, stackCollarLabels } from "../src/lib/fence.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const { default: Fence } = await loadWindow("FenceDiagramModal.jsx");
test.afterEach(() => closeWindows());

// `fan` holes from one collar, and one hole 400 m along the line
const holes = (fan) => [...Array.from({ length: fan }, (_, i) => ({ hole_id: `F${i + 1}`, md: [0, 100], wx: [0, 10 * i], wy: [0, 0], wz: [100, 0] })), { hole_id: "FAR", md: [0, 100], wx: [400, 400], wy: [0, 0], wz: [100, 0] }];
const open = (traces) => openWindow(h(Fence, { traces, litho: [], onClose() {} }), { project: {}, layers: {}, assays: [], customLayers: [] });
const chip = (w) => w.root.findAll((n) => n.props["data-names-hidden"] === "" && typeof n.type === "string");
const drawn = (w) => w.root.findAll((n) => n.type === "text" && /^(F\d+|FAR)$/.test(String(n.props.children))).length;

test("the count is the names past three in a stack", () => {
  assert.equal(hiddenNameCount({}), 0);
  assert.equal(hiddenNameCount({ a: 0, b: 1, c: 2 }), 0);
  assert.equal(hiddenNameCount(stackCollarLabels([1, 2, 3, 4, 5].map((id) => ({ id, x: 0, y: 0 })))), 2);
});

test("no chip while every name is drawn; one name; several; the chip and the drawn names add up to the holes", async () => {
  for (const [fan, said] of [[3, null], [4, "1 name hidden"], [6, "3 names hidden"]]) {
    const w = await open(holes(fan)), c = chip(w), ticked = w.root.findAll((n) => n.type === "input" && n.props.type === "checkbox" && n.props.checked && n.props.style?.margin === 0).length;
    if (!said) assert.equal(c.length, 0); else { assert.equal(w.words(c[0]), said); assert.equal(c[0].props.title, "Point at a hole to see its name."); }
    assert.equal(drawn(w) + (said ? parseInt(said, 10) : 0), ticked, `${fan} holes in the fan`);
    closeWindows();
  }
});

test("the chip follows the ticked holes", async () => {
  const w = await open(holes(4));
  assert.equal(chip(w).length, 1);
  await w.act(() => w.root.findAll((n) => n.type === "input" && n.props.type === "checkbox" && n.props.checked && n.props.style?.margin === 0)[0].props.onChange({ target: { checked: false } }));
  assert.equal(chip(w).length, 0);
});
