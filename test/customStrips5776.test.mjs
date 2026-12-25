// TASKS.csv #5776 — a custom layer hidden inside the lithology tube is drawn as a strip beside the hole. Synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { customStrips, hiddenLayers, lithRadius, MAX_STRIPS } from "../src/lib/viewer/customStrips.js";
import * as THREE from "three";
import { followTube } from "../src/lib/viewer/traceBarsSize.js";
import { pickBar } from "../src/lib/viewer/barPick.js";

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

// zoomed out the strip is as thin as the tube (3 to 8 px, gap 2 to 6), and the pick hits what is drawn
test("a strip follows its tube on screen, near and far", () => {
  assert.deepEqual(followTube(20, 8, 6), { width: 8, gap: 6 }, "close up: as before");
  assert.deepEqual(followTube(2, 8, 6), { width: 4, gap: 3 });
  assert.deepEqual(followTube(0.2, 8, 6), { width: 3, gap: 2.25 });
  const R = 2.2, W = 800, H = 600;
  // one 100 m interval down the middle of the view
  const pick = { n: 1, mid: new Float32Array([0, 0, 0]), dir: new Float32Array([0, -1, 0]), bar: new Float32Array([100, 0, 1]), width: 8, gap: 6, base: 0, clear: R };
  for (const dist of [100, 2000]) {
    const camera = new THREE.PerspectiveCamera(45, W / H, 1, 10000);
    camera.position.set(0, 0, dist); camera.updateMatrixWorld();
    const tubePx = (R * camera.projectionMatrix.elements[5] * 0.5 * H) / dist;
    const { width, gap } = followTube(tubePx, 8, 6);
    const hit = (out) => [W / 2 - out, W / 2 + out].some((x) => pickBar(pick, camera, W, H, x, H / 2, 0));
    assert.ok(hit(tubePx + gap + width / 2), `${dist}: the middle of the strip`);
    assert.ok(!hit(tubePx + gap - 0.5), `${dist}: the gap`);
    assert.ok(!hit(tubePx + gap + width + 0.5), `${dist}: past it`);
  }
});
