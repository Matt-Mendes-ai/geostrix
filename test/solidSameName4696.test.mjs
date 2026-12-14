// TASKS.csv #4696 — a solid named like a unit (or like another solid) got its own id under a repeated label: the counts merged the two
// (64 Host) while unitShell took the first id only (56). A name is one unit: a same-named solid's cells take that unit's id, so the
// counts and the shell agree. Synthetic geometry only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { surfacesToBlock } from "../src/lib/surfaceSolids.js";
import { unitShell } from "../src/lib/unitVolumes.js";
import { box } from "./helpers/meshBoxes.mjs";

const plane = (name, z, extra = {}) => ({ name, ...extra, positions: new Float64Array([-1, -1, z, 5, -1, z, 5, 5, z, -1, 5, z]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
const build = (tops, solids) => surfacesToBlock({ tops, solids, extent: [0, 4, 0, 4, 0, 4], cell: 1, extend: false });

test("a solid named like a unit is that unit: counts and the shell agree, and each label appears once", () => {
  const r = build([plane("Host top", 4, { unit: "Host" })], [box("Host", [1, 1, 1], [3, 3, 3])]);
  assert.equal(new Set(r.block.labels.filter(Boolean)).size, r.block.labels.filter(Boolean).length, `labels ${r.block.labels}`);
  assert.deepEqual(r.counts, { Host: 64 });
  assert.equal(unitShell(r.block, "Host").cells, 64);
});

test("two solids of one name are one unit, and a different solid between them keeps its own", () => {
  const r = build([plane("Host top", 4, { unit: "Host" })], [box("Ore", [0, 0, 0], [1, 1, 1]), box("Dyke", [1, 1, 1], [2, 2, 2]), box("Ore", [3, 3, 3], [4, 4, 4])]);
  assert.deepEqual(r.counts, { Host: 61, Ore: 2, Dyke: 1 });
  assert.equal(unitShell(r.block, "Ore").cells, 2);
  assert.equal(unitShell(r.block, "Dyke").cells, 1);
  assert.equal(unitShell(r.block, "Host").cells, 61);
});

test("a solid named like the unit above the tops joins it, also where no top crosses its column", () => {
  const top = { name: "Host top", unit: "Host", positions: new Float64Array([-1, -1, 2, 2, -1, 2, 2, 5, 2, -1, 5, 2]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) }; // covers columns x < 2 only
  const r = surfacesToBlock({ tops: [top], solids: [box("Cover", [3, 3, 3], [4, 4, 4])], extent: [0, 4, 0, 4, 0, 4], cell: 1, extend: false, topUnit: "Cover", ground: () => 10 });
  assert.equal(r.block.labels.filter((l) => l === "Cover").length, 1, `labels ${r.block.labels}`);
  assert.equal(r.counts.Cover, 16 + 1, "the 16 cells above the top, and the solid's cell where no top is");
  assert.equal(unitShell(r.block, "Cover").cells, r.counts.Cover);
});
