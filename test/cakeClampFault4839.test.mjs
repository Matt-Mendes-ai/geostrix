// TASKS.csv #4839 — the layer-cake counted the nodes where a top was held under the one above only in the first block, then reset the count
// when a fault split the model: a 70 m older-package top under a 30 m younger top was reported as held at every node with no fault, and not at
// all with a vertical fault through the middle, for the same output. Each block now keeps a mask per top of the nodes held there, and the
// report counts each node once, in the block whose surface it shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const EXT = [0, 100, 0, 100, 0, 100];
const picks = (name, west, east, pkg) => ({
  meshName: name, package: pkg,
  points: [[10, west], [20, west], [80, east], [90, east]].flatMap(([x, z]) => [20, 50, 80].map((y) => ({ x, y, z, hole_id: `DH-23-${x}-${y}` }))),
});
const fault = { meshName: "F", points: [0, 50, 100].map((y) => ({ x: 50, y, z: 50 })), orientations: [{ dip: 90, azimuth: 90 }] };
const run = (west, east, faults) => layerCake([picks("Young", 30, 30, 0), picks("Old", west, east, 1)], EXT, [10, 10, 10], { faults });
const heldOf = (r) => r.report.clamped.find((c) => c.unit === "Old");

test("identical blocks: every node held, with or without the fault, each counted once", () => {
  const plain = heldOf(run(70, 70, [])), faulted = heldOf(run(70, 70, [fault]));
  assert.ok(plain && plain.nodes === plain.of, JSON.stringify(plain));
  assert.ok(faulted, "the fault hid the clamp");
  assert.equal(faulted.nodes, faulted.of);
});

test("one side held: about half the nodes", () => {
  const r = run(70, 20, [fault]), h = heldOf(r);
  assert.ok(h, JSON.stringify(r.report.clamped));
  assert.ok(h.nodes > 0.4 * h.of && h.nodes < 0.6 * h.of, `${h.nodes} of ${h.of}`);
});

test("nothing held on either side: no clamp entry", () => {
  assert.equal(heldOf(run(20, 20, [fault])), undefined);
});
