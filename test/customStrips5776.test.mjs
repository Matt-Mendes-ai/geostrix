// TASKS.csv #5776 — a custom layer hidden inside the lithology tube is drawn as a strip beside the hole. Synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { customStrips, hiddenLayers, lithRadius, MAX_STRIPS } from "../src/lib/viewer/customStrips.js";

const lith = { rows: [{ hole_id: "SYN-1", from: 0, to: 100, value: "A" }], on: true, style: undefined };
const zones = (id, extra = {}) => ({ id, name: id, rows: [{ hole_id: "SYN-1", from: 10, to: 20, value: "Z1" }, { hole_id: "SYN-2", from: 5, to: 9, value: "Z2" }], ...extra });
const ids = (layers, visible = {}, styles = {}, l = lith) => hiddenLayers(layers, visible, styles, lithRadius(l)).map((x) => x.id);

test("a layer thinner than the lithology tube is hidden in it", () => assert.deepEqual(ids([zones("a")]), ["a"]));
test("nothing moves while lithology is off, empty or see-through", () => {
  assert.deepEqual(ids([zones("a")], {}, {}, { ...lith, on: false }), []);
  assert.deepEqual(ids([zones("a")], {}, {}, { ...lith, rows: [] }), []);
  assert.deepEqual(ids([zones("a")], {}, {}, { ...lith, style: { opacity: 0.5 } }), []);
});
test("a layer that already shows stays as it is", () => {
  assert.deepEqual(ids([zones("a")], { a: false }), [], "hidden by its eye");
  assert.deepEqual(ids([zones("a")], {}, { "custom:a": { size: 2 } }), [], "wider than the rock");
  assert.deepEqual(ids([zones("a")], {}, { "custom:a": { bar: true } }), [], "bars");
  assert.deepEqual(ids([{ id: "p", name: "p", rows: [{ hole_id: "SYN-1", depth: 3, value: "x" }] }]), [], "points only");
});
test("strips take a lane each, only on holes with lithology and shown, coded by the layer's colours", () => {
  const { bars, over } = customStrips({ customLayers: [zones("a"), zones("b")], visible: {}, styles: { "custom:b": { color: "#112233" } }, lith, holes: {} });
  assert.deepEqual(over, []);
  assert.deepEqual(bars.map((b) => [b.hole_id, b.lane, b.f, b.v]), [["SYN-1", 0, 1, "Z1"], ["SYN-1", 1, 1, "Z1"]]); // SYN-2 has no lithology: its tube shows
  assert.equal(bars[1].colour, "#112233");
  assert.match(bars[0].colour, /^(#|rgb|hsl)/);
  assert.equal(customStrips({ customLayers: [zones("a")], visible: {}, styles: {}, lith, holes: { "SYN-1": false } }).bars.length, 0);
});
test("past the last lane a layer is named, never dropped in silence", () => {
  const many = Array.from({ length: MAX_STRIPS + 2 }, (_, i) => zones(`l${i}`));
  const { over, bars } = customStrips({ customLayers: many, visible: {}, styles: {}, lith, holes: {} });
  assert.deepEqual(over, [`l${MAX_STRIPS}`, `l${MAX_STRIPS + 1}`]);
  assert.equal(new Set(bars.map((b) => b.lane)).size, MAX_STRIPS);
});
