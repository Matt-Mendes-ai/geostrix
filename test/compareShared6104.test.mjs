// TASKS.csv #6104 — Compare two interpretations whose model boxes differ: the share is of the ground both boxes cover, the same with A and B swapped and with other cell sizes;
// what one box alone covers is given beside it (it was counted as a difference from A's side only: 50 % one way, 0 % the other). Made-up blocks.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { compareBlocks, commonGrid, differCells, labelAt } from "../src/lib/interpretationCompare.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache"); mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-compare6104-")), out = path.join(dir, "t.mjs"); test.after(() => rmSync(dir, { recursive: true, force: true }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true; Object.assign(globalThis, { window: globalThis, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
writeFileSync(out, (await build({ entryPoints: [path.join(root, "src/modules/viewer/CompareTable.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" }, logLevel: "error",
  define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })).outputFiles[0].contents);
const Table = (await import(pathToFileURL(out))).default;
const words = (r) => { let t; act(() => { t = TestRenderer.create(React.createElement(Table, { r, nameA: "Base case", nameB: "With F2" })); }); return t.root.findAll((n) => typeof n.type === "string").map((n) => n.children.filter((c) => typeof c === "string").join("")).filter(Boolean); };

const mk = (dims, cell, unit, origin = { x: 1000, y: 2000, z: 0 }, units = ["Upper", "Lower"]) => {
  const codes = new Uint8Array(dims[0] * dims[1] * dims[2]); let i = 0;
  for (let ix = 0; ix < dims[0]; ix++) for (let iy = 0; iy < dims[1]; iy++) for (let iz = 0; iz < dims[2]; iz++) codes[i++] = units.indexOf(unit(origin.x + (ix + 0.5) * cell[0], origin.y + (iy + 0.5) * cell[1], origin.z + (iz + 0.5) * cell[2])) + 1;
  return { dims, origin, cell, units, codes };
};
const flat = (level) => (x, y, z) => (z < level ? "Lower" : "Upper"), near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-3, `${m || ""} ${a}, wanted ${b}`);
const small = mk([10, 10, 40], [5, 5, 5], flat(120)), wide = mk([20, 10, 40], [5, 5, 5], flat(120)); // 50 x 50 x 200 m and 100 x 50 x 200 m, the same geology
const swapped = (a, b, o) => { // the two orders give one answer, turned round
  const r = compareBlocks(a, b, o), q = compareBlocks(b, a, o), at = (s, i, j) => s.m3[s.names.indexOf(i)][s.names.indexOf(j)];
  assert.deepEqual(r.grid, q.grid); assert.deepEqual([r.share, r.differM3, r.totalM3, r.onlyA, r.onlyB], [q.share, q.differM3, q.totalM3, q.onlyB, q.onlyA]); assert.deepEqual(r.differ, q.differ);
  for (const i of r.names) for (const j of r.names) assert.equal(at(r, i, j), at(q, j, i), `${i} / ${j}`);
  return r;
};

test("#6104 the same geology in a wider box: nothing differs, either way; the wider one alone covers 0.5 Mm³", () => {
  const r = swapped(small, wide); assert.equal(r.share, 0); near(r.totalM3, 5e5); assert.equal(r.onlyA, 0); near(r.onlyB, 5e5);
  assert.equal(differCells(compareBlocks(wide, small)).a.length, 0, "nothing red in Difference");
  const same = compareBlocks(small, small); assert.deepEqual([same.onlyA, same.onlyB, same.share], [0, 0, 0]);
});
test("#6104 other cell sizes, a shifted box: the same share both ways, and the volumes of one box alone by hand", () => {
  const coarse = mk([7, 4, 13], [15, 14, 15], flat(120), { x: 1040, y: 1990, z: 10 }); // 105 x 56 x 195 m; shared with wide: 60 x 46 x 190
  const r = swapped(wide, coarse); near(r.totalM3, 60 * 46 * 190, "shared"); near(r.onlyA, 100 * 50 * 200 - 60 * 46 * 190, "only A"); near(r.onlyB, 105 * 56 * 195 - 60 * 46 * 190, "only B");
  const moved = swapped(wide, mk([7, 4, 13], [15, 14, 15], flat(90), { x: 1040, y: 1990, z: 10 })); assert.ok(moved.share > 0.05 && moved.share < 0.3, String(moved.share));
  near(differCells(moved).a.length * moved.grid.cell.reduce((p, c) => p * c, 1), moved.differM3, "the red cells are the table's volume");
  assert.deepEqual(commonGrid(wide, coarse, 500), commonGrid(coarse, wide, 500), "and on a coarsened grid");
});
// the shared rule (unitStates.js, the Deciding hole's too). A block with a null label: the cells of code 1 are "none of my units"
const rest = (units, unit, more = {}) => { const labels = units.map((u) => u ?? "?"), b = mk([10, 10, 40], [5, 5, 5], unit, undefined, labels); return { ...b, units, ...more }; };
test("#6104 inside both boxes, a model that says 'none of mine': a difference where it has the unit, the other's own volume where it has not", () => {
  const above = rest([null, "Lower"], (x, y, z) => (z < 120 ? "Lower" : "?")), r = swapped(small, above); // Upper is not a unit of the second: above Lower may well be Upper
  assert.equal(r.share, 0); near(r.totalM3, 50 * 50 * 120); near(r.onlyA, 50 * 50 * 80); assert.equal(r.onlyB, 0);
  const has = rest([null, "Lower", "Upper"], (x, y, z) => (z < 120 ? "Lower" : x < 1025 ? "?" : "Upper")), q = swapped(small, has); // it has Upper, and says it is not in the west half
  near(q.differM3, 25 * 50 * 80); near(q.share, 0.2); assert.deepEqual([q.onlyA, q.onlyB], [0, 0]);
  const named = swapped(small, { ...above, upper: "Upper" }); assert.equal(named.share, 0); near(named.totalM3, 5e5, "the run named the cells above its top"); assert.equal(named.onlyA, 0); assert.deepEqual([labelAt(above, 1010, 2010, 150), labelAt({ ...above, upper: "Upper" }, 1010, 2010, 150)], ["", "Upper"], "a section names what the table names");
  const none = swapped(above, rest([null, "Lower"], (x, y, z) => (z < 120 ? "Lower" : "?"))); near(none.totalM3, 50 * 50 * 120, "two 'none of mine' say nothing"); assert.deepEqual([none.onlyA, none.onlyB], [0, 0]);
});
test("#6104 a cell cut at the ground (code 0) is no statement: the other's rock there is its own volume; a coarse model against a fine one does not differ along the ground", () => {
  const cut = mk([10, 10, 40], [5, 5, 5], (x, y, z) => (z < 120 ? "Lower" : null)), r = swapped(small, cut); assert.equal(r.share, 0); near(r.onlyA, 50 * 50 * 80);
  const ground = (x) => 100 + (x - 1000), top = () => (x, y, z) => (z < ground(x) ? "Lower" : null), g = swapped(mk([10, 10, 40], [5, 5, 5], top()), mk([2, 2, 8], [25, 25, 25], top()), { groundAt: ground });
  assert.equal(g.share, 0); assert.ok(g.onlyA > 0 && g.onlyA < 0.1 * g.totalM3, String(g.onlyA));
  near(swapped(small, wide, { groundAt: () => 150 }).onlyB, 50 * 50 * 150, "below the terrain");
});
test("#6104 boxes with no ground in common: no share, two volumes", () => {
  for (const x of [1050, 5000]) { const r = swapped(small, mk([10, 10, 40], [5, 5, 5], flat(120), { x, y: 2000, z: 0 })); assert.equal(r.share, null); assert.equal(r.totalM3, 0); near(r.onlyA, 5e5); near(r.onlyB, 5e5); assert.equal(differCells(r).a.length, 0); }
});

test("#6104 the table: the one box's volume under it, only when there is any", () => {
  const w = words(compareBlocks(small, wide)); assert.equal(w[0], "0.0% differs"); assert.equal(w.at(-1), "Only With F2: 0.50 Mm³"); assert.ok(!w.some((s) => /^Only Base/.test(s)));
  assert.equal(words(compareBlocks(wide, small)).at(-1), "Only Base case: 0.50 Mm³"); assert.ok(!words(compareBlocks(small, small)).some((s) => /^Only/.test(s)));
  assert.deepEqual(words(compareBlocks(small, mk([10, 10, 40], [5, 5, 5], flat(120), { x: 5000, y: 0, z: 0 }))), ["—", "Only Base case: 0.50 Mm³", "Only With F2: 0.50 Mm³"]);
});
