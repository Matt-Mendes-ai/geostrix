// TASKS.csv #5992 — "Terrain from the model's top" for a geoh5 model, as for an OMF one; a rotated model is refused before the work (its terrain was 97 % empty and took 10 s)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isRotated } from "../src/lib/terrainFromModel.js";
import { isOldSgrid, offersTopTerrain, refusesRotated } from "../src/lib/modelSource.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { geoh5FixtureBytes } from "./helpers/geoh5Fixture.mjs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const grid = (n, [dx, dy, dz], keep = () => true) => { const c = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < 6; k++) if (keep(i, j, k)) c.push({ x: (i + 0.5) * dx, y: (j + 0.5) * dy, z: (k + 0.5) * dz, dx, dy, dz, value: 1 }); return c; };
const turn = (cells, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return cells.map((q) => ({ ...q, x: 431000 + q.x * c - q.y * s, y: 6212000 + q.x * s + q.y * c })); };
const model = (source, cells = grid(3, [10, 10, 5])) => ({ source, cells });

test("#5992 offered on a geoh5 or GOCAD model as on OMF, UBC and SimPEG ones; not on a table, a 2D grid (one level: its height is not the ground) or an SGrid of the old import (#5995)", () => {
  for (const s of ["ubc", "omf", "simpeg", "geoh5", "gocad"]) assert.ok(offersTopTerrain(model(s)), s);
  for (const s of ["csv", "res3dinv", "geoml", undefined]) assert.ok(!offersTopTerrain(model(s)), String(s));
  assert.ok(!offersTopTerrain(model("geoh5", grid(4, [10, 10, 5], (i, j, k) => k === 0))));
  const sg = (params) => ({ ...model("gocad"), params }); // the SGrid reader marks what it fills now; a Voxet never had the fault
  assert.ok(offersTopTerrain(sg({ tool: "GOCAD SGrid import", fill: "cells" }))); assert.ok(offersTopTerrain(sg({ tool: "GOCAD Voxet import" })));
  assert.ok(!offersTopTerrain(sg({ tool: "GOCAD SGrid import", reachM: 26.1 }))); assert.ok(isOldSgrid(sg({ tool: "GOCAD SGrid import", reachM: 26.1 }))); assert.ok(!isOldSgrid(sg({ tool: "GOCAD Voxet import" })) && !isOldSgrid(model("omf")));
  const card = read("components/BlockModelCard.jsx"); assert.match(card, /isOldSgrid\(model\) && <small[^\n]*tr\("From an older import, too thick on slopes: import the file again\."\)/);
});

test("#5992 rotated: known from the blocks, at any angle and block shape, in map coordinates", () => {
  for (const size of [[25, 25, 5], [40, 10, 5], [10, 40, 20]]) for (const deg of [0.5, 3, 10, 30, 45, 60, 89]) assert.ok(isRotated(turn(grid(12, size), deg)), `${size} at ${deg}`);
});

test("#5992 not rotated: a regular model, one with holes or scattered blocks, padding cells, sub-blocks", () => {
  for (const size of [[25, 25, 5], [40, 10, 5], [10, 40, 20]]) assert.ok(!isRotated(turn(grid(12, size), 0)), String(size));
  assert.ok(!isRotated(grid(12, [25, 25, 5], (i, j, k) => (i * 7 + j * 3 + k) % 5 === 0)), "scattered");
  assert.ok(!isRotated(grid(12, [25, 25, 5], (i, j, k) => (i + j + k) % 2 === 0)), "a chessboard: only diagonal neighbours");
  const w = [100, 50, 25, 25, 25, 50, 100], at = w.map((d, i) => w.slice(0, i).reduce((a, b) => a + b, 0) + d / 2);
  assert.ok(!isRotated(w.flatMap((dx, i) => w.flatMap((dy, j) => [0, 1, 2].map((k) => ({ x: at[i], y: at[j], z: k * 10, dx, dy, dz: 10, value: 1 }))))), "a tensor mesh");
  const sub = grid(8, [20, 20, 10]).flatMap((c, i) => (i % 3 ? [c] : [-5, 5].flatMap((a) => [-5, 5].map((b) => ({ ...c, x: c.x + a, y: c.y + b, dx: 10, dy: 10 })))));
  assert.ok(!isRotated(sub), "sub-blocks"); assert.ok(!isRotated([])); assert.ok(!isRotated(grid(1, [10, 10, 5])));
});

test("#5992 a geoh5 block model, rotated in the file or not, also after the project is saved and opened", async () => {
  for (const [blockRotation, want] of [[0, false], [30, true]]) {
    const { voxelModels } = await geoh5ToProjectObjects(await geoh5FixtureBytes({ blockRotation }), 1e6), m = voxelModels.find((q) => /^Resistivity/.test(q.name));
    assert.equal(isRotated(m.cells), want); assert.equal(isRotated(expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([{ id: "a", ...m }]))))[0].cells), want);
  }
});

test("#5992 half a million blocks are looked at in a moment, and refused before any terrain is made: geoh5 and OMF", () => {
  const big = turn(grid(290, [25, 25, 5]), 30), t0 = performance.now(); assert.ok(isRotated(big)); assert.ok(performance.now() - t0 < 1500, `${big.length} blocks`);
  for (const source of ["geoh5", "omf"]) assert.ok(refusesRotated({ source }), source); for (const source of ["ubc", "simpeg", "gocad"]) assert.ok(!refusesRotated({ source }), source);
  const a = read("components/blockModelActions.js"), at = a.indexOf("const terrainFromModelTop"), body = a.slice(at, at + 900);
  assert.ok(body.indexOf("refusesRotated(model) && isRotated(model.cells)") > 0 && body.indexOf("isRotated(") < body.indexOf("terrainFromBlockModel("));
  assert.match(read("components/BlockModelCard.jsx"), /onTerrain && offersTopTerrain\(model\) &&/);
});
