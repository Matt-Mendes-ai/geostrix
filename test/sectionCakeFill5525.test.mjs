// TASKS.csv #5525 — a layer-cake's section fill comes from its unit tops: a 0.7 m seam between 30 m cells is found where it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const { slabUnitAt } = await import("../src/lib/modelSection.js");

// nodes at x = 15, 45, 75; the seam's top dips from -100 to -106, 0.7 m thick
const nx = 3, ny = 2, row = (f) => Float32Array.from({ length: nx * ny }, (_, q) => f(q % nx));
const slabs = { nx, ny, xmin: 0, ymax: 60, cellX: 30, cellY: 30, tops: [row((i) => -100 - 3 * i), row((i) => -100.7 - 3 * i), row(() => -200)] };
const block = { extent: [0, 90, 0, 60, -300, 0], labels: [null, "Seam", "Sandstone", "Base"] };
const at = slabUnitAt(slabs, block);

test("the seam is where the tops put it, between cells", () => {
  assert.equal(at(30, 30, -101.8), "Seam"); // the top there is -101.5
  assert.equal(at(30, 30, -101.4), null); // above the first top
  assert.equal(at(30, 30, -102.3), "Sandstone");
  assert.equal(at(30, 30, -250), "Base");
});

test("outside the model there is no unit", () => {
  assert.equal(at(91, 30, -50), undefined);
  assert.equal(at(30, 30, -301), undefined);
});

test("the section payload uses it for a layer-cake", () => {
  assert.match(fs.readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8"), /lb\.slabs \? slabUnitAt\(lb\.slabs, lb\.block\)/);
});
