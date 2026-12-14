// TASKS.csv #4935 (Codex audit 29, GS-287) — RTP's declination from grid north took the grid centre in local metres with the project EPSG alone:
// on a local grid tied to a real CRS, two ties with the same centre numbers but different rotations gave the same convergence, though true
// north lies at different bearings on each grid. The centre now goes through the tie to the tie's CRS, and the bearing of true north comes back
// in local axes (the tie's rotation added, as every other bearing is). Synthetic ties.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridDeclination, gridDeclinationTied } from "../src/lib/gridConvergence.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

const W = { x: 640000, y: 6200000 }, epsg = 32609; // UTM 9 north, off the central meridian: a convergence of a degree or so

test("a 30° tie: true north is 30° further round on the local grid than on the CRS's", () => {
  const plain = gridDeclination(20, W.x, W.y, epsg);
  const tie = tieFromOrigin({ lx: 1000, ly: 2000, wx: W.x, wy: W.y, rotationDeg: 30, epsg });
  const d = gridDeclinationTied(20, 1000, 2000, null, tie);
  assert.ok(Math.abs(d.convergence - (plain.convergence + 30)) < 1e-6, `${d.convergence} vs ${plain.convergence}`);
  assert.ok(Math.abs(d.grid - (20 + plain.convergence + 30)) < 1e-6);
  // the same local centre with another rotation gives another answer
  const tie2 = tieFromOrigin({ lx: 1000, ly: 2000, wx: W.x, wy: W.y, rotationDeg: -10, epsg });
  assert.ok(Math.abs(gridDeclinationTied(20, 1000, 2000, null, tie2).convergence - (plain.convergence - 10)) < 1e-6);
});

test("an identity tie, and an ordinary projected grid (the controls)", () => {
  const plain = gridDeclination(20, W.x, W.y, epsg);
  const id = tieFromOrigin({ lx: W.x, ly: W.y, wx: W.x, wy: W.y, rotationDeg: 0, epsg });
  assert.ok(Math.abs(gridDeclinationTied(20, W.x, W.y, null, id).convergence - plain.convergence) < 1e-9);
  assert.deepEqual(gridDeclinationTied(20, W.x, W.y, epsg, null), plain);
});

test("wired: RTP / RTE take the convergence through the project's tie", () => {
  const r = readFileSync(new URL("../src/modules/RasterModule.jsx", import.meta.url), "utf8");
  assert.match(r, /gridDeclinationTied\(D, cx, cy, project\?\.epsg, tieOf\(project\)\)/);
});
