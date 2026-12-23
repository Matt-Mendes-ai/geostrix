// TASKS.csv #5504 — two made-up boxes that overlap by 500 m3 are one closed mesh with no sure volume: said, and none given.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { solidCrossing, withoutVolume } from "../src/lib/solidCrossing.js";

const F = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const box = (x, y, z, a) => [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].flatMap((q) => [x + q[0] * a, y + q[1] * a, z + q[2] * a]);
const geo = (...boxes) => ({ attributes: { position: { array: Float32Array.from(boxes.flat()) } }, index: { array: Uint32Array.from(boxes.flatMap((_, k) => F.map((i) => i + 8 * k))) } });

test("overlapping boxes cross, one box does not", async () => {
  assert.deepEqual(await solidCrossing(geo(box(0, 0, 0, 20), box(15, 5, 5, 10))), { crossing: true, unchecked: false });
  assert.deepEqual(await solidCrossing(geo(box(0, 0, 0, 20))), { crossing: false, unchecked: false });
});

test("its volume and tonnage figures are left out of the parameters, and the file says why", () => {
  assert.deepEqual(withoutVolume({ tool: "t", volumeM3: 9, tonnes: 1, removedM3: 2, cells: 3 }), { tool: "t", cells: 3 });
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../src/lib/meshExport.js"), /if \(extra\.crossing\) out\.push\("The surfaces of this mesh cross/);
  assert.match(read("../src/modules/viewer/exportSurface.js"), /if \(crossing\) \{ vol\.watertight = false; prov = withoutVolume\(prov\); \}/);
});
