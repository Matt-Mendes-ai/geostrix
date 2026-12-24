// TASKS.csv #5527 — Build the blocks starts with a block height the thinnest unit survives: 20 m cubes made coal seams scattered patches
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surfacesToBlock, suggestCellSize, suggestCellHeight, unitThickness, LIGHT_BLOCKS } from "../src/lib/surfaceSolids.js";

const X = 1120, Y = 940, n = 30;
const sheet = (name, f, extra = {}) => { const p = [], ix = [], id = (i, j) => i * (n + 1) + j; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) p.push((X * i) / n, (Y * j) / n, f((X * i) / n, (Y * j) / n)); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) ix.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1)); return { name, positions: new Float64Array(p), indices: new Uint32Array(ix), ...extra }; };
// made-up coal: S1 2.0-3.0 m thick, S2 0.8 m thinning out to the east, between roof, interburden and floor
const d = (x, y) => 190 - 0.03 * x + 6 * Math.sin(y / 180), t1 = (x) => 2.5 + 0.5 * Math.sin(x / 200), t2 = (x) => Math.max(0, 0.8 * (1 - x / 900));
const coal = [sheet("S1", d), sheet("PT", (x, y) => d(x, y) - t1(x)), sheet("S2", (x, y) => d(x, y) - 40), sheet("FL", (x, y) => d(x, y) - 40 - t2(x))], ext = [0, X, 0, Y, 0, 200];
const columnsWith = (r, unit) => { const [nx, ny, nz] = r.block.resolution, id = r.block.labels.indexOf(unit) + 1; let c = 0; for (let q = 0; q < nx * ny; q++) for (let k = 0; k < nz; k++) if (r.block.ids[q * nz + k] === id) { c++; break; } return c / (nx * ny); };

test("the thickness of each unit between the contacts, the lowest left out", () => {
  const t = unitThickness({ tops: coal, extent: ext });
  assert.deepEqual(t.map((u) => u.unit), ["S2", "S1", "PT"]); assert.ok(t[0].m > 0.3 && t[0].m < 0.5); assert.ok(Math.abs(t[1].m - 2.5) < 0.35); assert.ok(Math.abs(t[2].m - 37.5) < 0.6);
  const cover = unitThickness({ tops: [sheet("Base of COV", (x, y) => d(x, y) - 9, { unit: "COV", role: "base" })], extent: ext, ground: d, coverUnit: "COV" });
  assert.equal(cover[0].unit, "COV"); assert.ok(Math.abs(cover[0].m - 9) < 0.1);
});

test("a 2-3 m seam is whole at the height the panel starts with, and was patches in cubes", () => {
  const cell = suggestCellSize(ext); assert.equal(cell, 10);
  const wide = 20, z = suggestCellHeight(ext, wide, unitThickness({ tops: coal, extent: ext })); // the review's 20 m blocks
  assert.ok(z <= 2.5, String(z)); assert.ok(Math.round(X / wide) * Math.round(Y / wide) * Math.round(200 / z) <= LIGHT_BLOCKS);
  const cubes = surfacesToBlock({ tops: coal, extent: ext, cell: wide }), flat = surfacesToBlock({ tops: coal, extent: ext, cell: wide, cellZ: z });
  assert.ok(columnsWith(cubes, "S1") < 0.3, `cubes ${columnsWith(cubes, "S1")}`); assert.ok(columnsWith(flat, "S1") > 0.98, `flat ${columnsWith(flat, "S1")}`);
  const truth = [...Array(X)].reduce((a, _, x) => a + t1(x + 0.5) * Y, 0); assert.ok(Math.abs((flat.counts.S1 * flat.cellVolume) / truth - 1) < 0.05);
});

test("cubes, as before, where every unit is three blocks thick or there is one contact", () => {
  const thick = [sheet("A", () => 180), sheet("B", () => 100), sheet("C", () => 20)];
  assert.equal(suggestCellHeight(ext, 20, unitThickness({ tops: thick, extent: ext })), null);
  assert.equal(suggestCellHeight(ext, 20, unitThickness({ tops: [thick[0]], extent: ext })), null);
  assert.equal(suggestCellHeight(ext, 20, []), null);
});

test("the height stops where the model would no longer be light", () => {
  const z = suggestCellHeight([0, 1120, 0, 940, -800, 200], 20, [{ unit: "S2", m: 0.8 }]); assert.equal(z, 10);
  assert.ok(56 * 47 * Math.round(1000 / z) <= LIGHT_BLOCKS); assert.equal(suggestCellHeight([0, 1120, 0, 940, -1200, 200], 20, [{ unit: "S2", m: 0.8 }]), null);
});

test("the panel: a typed height wins, the box is in metres, thin units are named", () => {
  const p = readFileSync(new URL("../src/components/SurfaceSolidsPanel.jsx", import.meta.url), "utf8"), v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(p, /const cellZ = Number\(cellZIn\) > 0 \? Number\(cellZIn\) : autoZ/); assert.match(p, /thinner \/\* #5527 \*\//);
  assert.match(v, /Thinner than one block: \{list\}\. Lower Block height\./); assert.match(v, /\{nz\}, \{box\} m\): \{units\}/);
});
