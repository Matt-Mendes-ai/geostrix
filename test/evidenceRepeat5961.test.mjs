// TASKS.csv #5961 — the same evidence added twice counted twice in Evidence overlay, with nothing said. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { fuzzyCombine, repeatedEvidence, repeatCounts } from "../src/lib/evidence.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const Pane = (await loadWindow("EvidenceOverlayPane.jsx")).default;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

const cells = []; for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 4; z++) cells.push({ x: 500050 + x * 100, y: 6000050 + y * 100, z: 50 + z * 100, dx: 100, dy: 100, dz: 100, value: x + y + z });
const pane = async () => {
  const w = await openWindow(React.createElement(Pane, { onClose() {} }), { voxelModels: [{ id: "a", name: "Chargeability", cells, visible: true }, { id: "b", name: "Resistivity", cells, visible: true }], collars: [], project: { epsg: 26909, crsSet: true } });
  w.add = async (value) => { if (!w.named("select", "Add evidence").length) await w.click("Add evidence"); await w.act(() => w.one("select", "Add evidence").props.onClick({ target: { tagName: "OPTION", value }, currentTarget: { value } })); };
  w.said = () => w.has("data-evidence-repeat"); w.cards = () => w.has("data-evidence-card");
  const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join("")); w.words = words;
  w.remove = () => w.act(() => w.said()[0].findAll((n) => n.type === "button")[0].props.onClick());
  return w;
};

test("#5961 a source added again with the same settings is said before the run, with Remove; Compute stays open", async () => {
  const w = await pane(); await w.add("vox:max:a"); assert.equal(w.said().length, 0);
  await w.add("vox:max:b"); await w.add("vox:min:a"); assert.equal(w.said().length, 0, "another source, or another reading of it, is not a repeat");
  await w.add("vox:max:a"); assert.equal(w.said().length, 1); assert.match(w.words(w.said()[0]), /^Added 2 times with the same settings: .*Chargeability.*\. Each one counts\./);
  await w.add("vox:max:a"); assert.match(w.words(w.said()[0]), /Added 3 times/);
  assert.equal(w.host((x) => x.type === "button" && w.words(x) === "Compute")[0].props.disabled, false, "it runs when it is wanted");
  await w.remove(); assert.match(w.words(w.said()[0]), /Added 2 times/); await w.remove(); assert.equal(w.said().length, 0); assert.equal(w.cards().length, 3, "one of each stays");
});

test("#5961 the same source with another direction, end, filter, reach, band or set of holes is not a repeat", () => {
  const a = { id: 1, key: "el:Au", kind: "element", ref: "Au", shape: "increasing", low: 1, high: 5, log: false, field: "medium", value: "soil", reach: 200 }, twice = (p) => repeatedEvidence([a, { ...a, id: 2, ...p }]).length;
  assert.equal(twice({}), 1); assert.equal(twice({ label: "a new name", lowText: "1.0", endsEdited: true }), 1, "what is not a setting is not compared");
  for (const p of [{ key: "el:Cu", ref: "Cu" }, { shape: "decreasing" }, { low: 2 }, { high: 6 }, { log: true }, { value: "rock" }, { value: "" }, { field: "", value: "" }, { reach: 300 }, { zMin: 100 }, { zMax: 100 }, { lowest: true }, { hpick: "zone=A" }]) assert.equal(twice(p), 0, JSON.stringify(p));
  const d = { id: 1, key: "dist:7", kind: "distance", ref: "7", shape: "decreasing", low: 0, high: 500, field: "", value: "" };
  assert.equal(repeatedEvidence([{ ...d, reach: 100 }, { ...d, id: 2, reach: 900, field: "type" }]).length, 1, "a distance has no reach, and a field with no value picked filters nothing");
  assert.deepEqual(repeatedEvidence([a, d, { ...a, id: 3 }, { ...d, id: 4 }, { ...a, id: 5 }]).map((g) => g.map((l) => l.id)), [[1, 3, 5], [1, 4]]); assert.deepEqual(repeatedEvidence([]), []); assert.deepEqual(repeatedEvidence(null), []);
});

test("#5961 'each one counts' only where it does; the scores are what they were", () => {
  const m = Float32Array.of(0.5), at = (n, op) => fuzzyCombine(Array(n).fill(m), op, 0.9)[0];
  assert.deepEqual([1, 2, 3].map((n) => +at(n, "gamma").toFixed(3)), [0.5, 0.672, 0.72]);
  for (const op of ["and", "or", "product", "sum", "gamma"]) assert.equal(repeatCounts(op, false), Math.abs(at(2, op) - at(1, op)) > 1e-6, op);
  assert.equal(repeatCounts("and", true), true, "the weights add a copy whatever the operator");
});
