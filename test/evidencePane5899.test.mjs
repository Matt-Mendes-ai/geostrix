// TASKS.csv #5899, #5920 — the Evidence overlay pane mounted: a row that opened by itself stays open while it is filled in, and the list of sources is
// read with the arrow keys before anything is added. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const Pane = (await loadWindow("EvidenceOverlayPane.jsx")).default;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

const cells = []; for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 4; z++) cells.push({ x: 500050 + x * 100, y: 6000050 + y * 100, z: 50 + z * 100, dx: 100, dy: 100, dz: 100, value: x + y + z });
const model = (id, name) => ({ id, name, cells, visible: true });
const pane = async () => {
  const w = await openWindow(React.createElement(Pane, { onClose() {} }), { voxelModels: [model("a", "Chargeability"), model("b", "Resistivity")], collars: [], project: { epsg: 26909, crsSet: true } });
  const list = () => w.one("select", "Add evidence"), kinds = () => list().findAll((o) => o.type === "option").map((o) => o.props.value);
  w.kinds = kinds; w.cards = () => w.has("data-evidence-card").map((c) => c.props["data-evidence-card"] === "open");
  w.arrow = (value) => w.act(() => list().props.onChange?.({ target: { value }, currentTarget: { value } }));
  w.enter = (value) => w.act(() => list().props.onKeyDown?.({ key: "Enter", target: { value }, currentTarget: { value }, preventDefault() {}, stopPropagation() {} }));
  w.press = (value) => w.act(() => list().props.onClick?.({ target: { tagName: "OPTION", value }, currentTarget: { value } }));
  w.add = async (value) => { if (!w.named("select", "Add evidence").length) await w.click("Add evidence"); const n = w.cards().length; await w.press(value); if (w.cards().length === n) await w.arrow(value); };
  return w;
};

test("#5899 a row that opened by itself stays open after 'Elevation from', until it is folded", async () => {
  const w = await pane(); await w.add("vox:max:a"); assert.deepEqual(w.cards(), [true], "it reads the whole column: it needs a look");
  await w.set("Elevation from", "100", "input"); assert.deepEqual(w.cards(), [true], "'to' is still to be typed");
  await w.set(/^to \(m\)|^to$/, "250", "input"); assert.deepEqual(w.cards(), [true]);
  await w.act(() => w.host((x) => x.type === "button" && x.props["aria-expanded"] === true && /sp-row-name/.test(x.props.className))[0].props.onClick()); assert.deepEqual(w.cards(), [false], "folded by hand");
});
test("#5899 the next evidence that needs a look still opens by itself", async () => {
  const w = await pane(); await w.add("vox:max:a"); await w.set("Elevation from", "100", "input"); await w.add("vox:max:b"); assert.deepEqual(w.cards(), [false, true]);
  await w.click("Remove this evidence"); assert.deepEqual(w.cards(), [false], "nothing left that needs a look: the finished one does not come open again");
});
test("#5920 the arrow keys move through the sources; Enter or a click adds one", async () => {
  const w = await pane(); assert.ok(w.kinds().length >= 6);
  await w.arrow("vox:max:a"); await w.arrow("vox:min:a"); assert.deepEqual(w.cards(), [], "reading the list adds nothing");
  await w.enter(""); assert.deepEqual(w.cards(), []);
  await w.enter("vox:min:a"); assert.equal(w.cards().length, 1);
  await w.click("Add evidence"); await w.press("vox:max:b"); assert.equal(w.cards().length, 2);
});
