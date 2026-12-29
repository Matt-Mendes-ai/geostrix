// TASKS.csv #5995 — a GOCAD SGrid came in too thick: a block took any sample within the LONGEST spacing, in height too, so 25 x 25 x 5 m cells on a 17 degree slope gave 43 % too
// much volume and a top 25 m too high. A block is filled when its centre lies in a cell of the SGrid. Made-up grids only, each with a body known in closed form.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blockVolume } from "../src/lib/blockVolume.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { sgridSamples, sgridLattice, resampleSgrid, sgridCells } from "../src/lib/gocadSgrid.js";
import { voxetToUbc } from "../src/lib/gocadVoxet.js";
import { ubcMeshToCells } from "../src/lib/voxel.js";
import { terrainFromBlockModel } from "../src/lib/terrainFromModel.js";

const DX = 25, DZ = 5;
// n columns each way, nk nodes high: node(i, j, k) -> x y z; -> the import's lattice, its cells and the value of each (its sample's number)
function sgrid([nu, nv, nw], node, align, opt) {
  const p = new Float64Array(nu * nv * nw * 3); let o = 0;
  for (let k = 0; k < nw; k++) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const q of node(i, j, k)) p[o++] = q;
  const smp = sgridSamples({ n: [nu, nv, nw], align }, p), L = sgridLattice(smp, opt), v = resampleSgrid(L, Float64Array.from({ length: smp.count }, (_, s) => s + 1)), { mesh, values } = voxetToUbc(L.header, v);
  return { smp, L, v, cells: ubcMeshToCells(mesh, Array.from(values)) };
}
const volume = (cells) => cells.reduce((s, c) => s + c.dx * c.dy * c.dz, 0);
// the terrain's nodes against the true top: [mean, worst] in metres
function topError(cells, top) {
  const t = terrainFromBlockModel(cells), mask = t.noDataMask ? Buffer.from(t.noDataMask, "base64") : null, z = typeof t.elevations === "string" ? new Float32Array(Uint8Array.from(Buffer.from(t.elevations, "base64")).buffer) : t.elevations, at = new Map(), e = [];
  for (const c of cells) { const k = `${c.x},${c.y}`, h = c.z + c.dz / 2; if (!(at.get(k)?.[2] >= h)) at.set(k, [c.x, c.y, h]); }
  assert.ok(z.length === t.gridW * t.gridH && (mask || at.size === z.length), "the terrain covers the columns");
  for (const [x, y, h] of at.values()) e.push(h - top(x, y));
  return [e.reduce((a, b) => a + b, 0) / e.length, Math.max(...e.map(Math.abs))];
}
// an empty block with a filled one below and above it in its column, or on both sides in a row
function holes({ L, v }) {
  const [nx, ny, nz] = L.header.n, at = (i, j, k) => v[i + j * nx + k * nx * ny]; let n = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let last = -1; for (let k = 0; k < nz; k++) if (Number.isFinite(at(i, j, k))) { if (last >= 0) n += k - last - 1; last = k; } }
  return n;
}
const NU = 33, NV = 31, NW = 21, tan = (d) => Math.tan(d * Math.PI / 180);
const layers = (top, base = null) => (i, j, k) => { const x = i * DX, y = j * DX, t = top(x, y), b = base ? base(x, y) : t - (NW - 1) * DZ; return [x, y, b + (t - b) * k / (NW - 1)]; };
const SHAPES = {
  flat: () => 500, "sloping 10": (x) => 500 + tan(10) * x, "sloping 17": (x) => 500 + tan(17) * x, "sloping 30": (x) => 500 + tan(30) * x, "sloping 30 across both": (x, y) => 500 + tan(30) * (x * 0.6 + y * 0.8),
  folded: (x) => 500 + 20 * Math.sin(x / 80), "folded hard": (x, y) => 500 + 40 * Math.sin(x / 60) * Math.cos(y / 90),
};

for (const align of ["CELLS", "POINTS"]) {
  test(`#5995 values on the ${align === "CELLS" ? "cells" : "nodes"}: the volume within 3 %, the top within half a block on average, no holes`, () => {
    for (const [name, top] of Object.entries(SHAPES)) {
      const g = sgrid([NU, NV, NW], layers(top), align), half = align === "POINTS" ? 1 : 0; // a node's cell reaches half way to the next node, and as far past the last one
      const truth = (NU - 1 + half) * (NV - 1 + half) * DX * DX * (NW - 1 + half) * DZ, off = volume(g.cells) / truth - 1;
      const [mean, worst] = topError(g.cells, (x, y) => top(x, y) + half * DZ / 2);
      assert.ok(Math.abs(off) < 0.03, `${name}: volume ${(100 * off).toFixed(1)} %`);
      assert.ok(Math.abs(mean) <= DZ / 2, `${name}: the top is ${mean.toFixed(1)} m off on average`);
      assert.ok(worst <= DZ + (name.startsWith("folded") ? 2.5 : 0.1), `${name}: ${worst.toFixed(1)} m at worst`); // folds: the grid's own chords
      assert.equal(holes(g), 0, `${name}: holes`);
      assert.equal(g.L.header.n[0], NU - 1 + half, `${name}: a column of blocks per column of the grid`);
    }
  });

  test(`#5995 values on the ${align === "CELLS" ? "cells" : "nodes"}: a pinched-out grid, and one tilted 30 degrees as a block`, () => {
    // the base meets the top at the east edge: a wedge, 100 m thick in the west
    const top = (x) => 500 + tan(10) * x, L = (NU - 1) * DX, thick = (x) => 100 * Math.max(0, 1 - x / L), g = sgrid([NU, NV, NW], layers(top, (x) => top(x) - thick(x)), align), half = align === "POINTS" ? 1 : 0;
    const truth = align === "CELLS" ? L * (NV - 1) * DX * 50 : NV * DX * (NW / (NW - 1)) * 100 * (NU - 1) * DX * (0.5 + 0.5 / (NU - 1)), off = volume(g.cells) / truth - 1;
    assert.ok(Math.abs(off) < 0.04, `wedge: volume ${(100 * off).toFixed(1)} %`); assert.equal(holes(g), 0);
    const a = Math.PI / 6, t = sgrid([NU, NV, NW], (i, j, k) => { const u = i * DX, w = k * DZ; return [u * Math.cos(a) - w * Math.sin(a), j * DX, u * Math.sin(a) + w * Math.cos(a)]; }, align);
    const o2 = volume(t.cells) / ((NU - 1 + half) * (NV - 1 + half) * (NW - 1 + half) * DX * DX * DZ) - 1;
    assert.ok(Math.abs(o2) < 0.03, `tilted: volume ${(100 * o2).toFixed(1)} %`); assert.equal(holes(t), 0);
  });
}

test("#5995 a block takes the value of the cell it lies in: along a sloping layer, not from the layer beside it", () => {
  for (const align of ["CELLS", "POINTS"]) for (const deg of [0, 10, 30]) {
    const g = sgrid([NU, NV, NW], layers((x) => 500 + tan(deg) * x), align), [nx, ny] = g.L.header.n, [a, b] = g.smp.dims, seen = new Set(); let wrong = 0;
    g.v.forEach((s, o) => { if (!Number.isFinite(s)) return; seen.add(s); const i = o % nx, j = Math.floor(o / nx) % ny, z = g.L.header.origin[2] + Math.floor(o / (nx * ny)) * g.L.step[2]; s--; if (s % a !== i || Math.floor(s / a) % b !== j || Math.abs(g.smp.xyz[3 * s + 2] - z) > DZ / 2 + 0.01) wrong++; });
    assert.equal(wrong, 0, `${align} ${deg}`); assert.ok(seen.size > 0.9 * g.smp.count, `${align} ${deg}: ${seen.size} of ${g.smp.count} values are in the model`);
  }
});

test("#5995 real coordinates as the file keeps them (4-byte numbers: half a metre at 6,212,000 N), a missing node, a grid turned in plan and an upside-down one: no holes", () => {
  const top = (x) => 500 + tan(17) * x, f = Math.fround;
  for (const align of ["CELLS", "POINTS"]) {
    const base = layers(top), utm = (i, j, k) => { const [x, y, z] = base(i, j, k); return [f(431000 + x), f(6212000 + y), f(z)]; };
    const half = align === "POINTS" ? 1 : 0, truth = (NU - 1 + half) * (NV - 1 + half) * DX * DX * (NW - 1 + half) * DZ;
    for (const [name, node] of [["utm", utm], ["upside down", (i, j, k) => utm(i, j, NW - 1 - k)], ["mirrored", (i, j, k) => utm(NU - 1 - i, j, k)], ["turned 33", (i, j, k) => { const [x, y, z] = base(i, j, k), c = Math.cos(0.576), s = Math.sin(0.576); return [f(431000 + x * c - y * s), f(6212000 + x * s + y * c), f(z)]; }]]) {
      const g = sgrid([NU, NV, NW], node, align), off = volume(g.cells) / truth - 1;
      assert.ok(Math.abs(off) < 0.03, `${align} ${name}: volume ${(100 * off).toFixed(1)} %`); assert.equal(holes(g), 0, `${align} ${name}`);
    }
    const gap = sgrid([NU, NV, NW], (i, j, k) => (i === 9 && j === 9 && k === 9 ? [NaN, NaN, NaN] : utm(i, j, k)), align); assert.ok(gap.cells.length > 0.99 * truth / (DX * DX * DZ));
  }
});

test("#5995 a grid over the lattice's limit: bigger blocks, the same body", () => {
  const g = sgrid([NU, NV, NW], layers((x) => 500 + tan(17) * x), "CELLS", { maxNodes: 8000 }), off = volume(g.cells) / ((NU - 1) * (NV - 1) * DX * DX * (NW - 1) * DZ) - 1;
  assert.ok(g.L.coarsened && g.L.header.n.reduce((a, b) => a * b) <= 8000); assert.ok(Math.abs(off) < 0.05, `${(100 * off).toFixed(1)} %`); assert.equal(holes(g), 0);
});

test("#5995 blocks merged to the cell budget keep the share that is in the grid: the volume stays, and is saved with the project", () => {
  for (const align of ["CELLS", "POINTS"]) for (const deg of [0, 17, 30]) {
    const g = sgrid([NU, NV, NW], layers((x) => 500 + tan(deg) * x), align), half = align === "POINTS" ? 1 : 0, truth = (NU - 1 + half) * (NV - 1 + half) * DX * DX * (NW - 1 + half) * DZ, vals = Float64Array.from({ length: g.smp.count }, () => 2);
    const whole = sgridCells(g.L, vals, 1e6), m = sgridCells(g.L, vals, 5000), kept = (cells) => cells.reduce((s, c) => s + blockVolume(c), 0) / truth - 1;
    assert.equal(whole.by, null); assert.ok(whole.cells.every((c) => c.coverage === undefined)); assert.ok(m.by && m.cells.length <= 5000 && m.cells.every((c) => Math.abs(c.value - 2) < 1e-12));
    assert.ok(Math.abs(kept(m.cells)) < 0.03, `${align} ${deg}: ${(100 * kept(m.cells)).toFixed(1)} %`); assert.ok(Math.abs(kept(m.cells) - kept(whole.cells)) < 1e-9, "as before the merge");
    if (deg) assert.ok(volume(m.cells) / truth > 1.05 && m.cells.some((c) => c.coverage < 1), "counted whole it was thicker");
    assert.ok(Math.abs(kept(expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([{ id: "a", source: "gocad", cells: m.cells }]))))[0].cells) - kept(m.cells)) < 1e-6);
  }
  const no = sgrid([NU, NV, NW], layers(() => 500), "CELLS"), v = new Float64Array(no.smp.count).fill(1); v.fill(NaN, 0, v.length / 2); // the lower half has no value: not in the volume
  assert.ok(Math.abs(sgridCells(no.L, v, 2000).cells.reduce((s, c) => s + blockVolume(c), 0) / ((NU - 1) * (NV - 1) * DX * DX * 50) - 1) < 1e-6);
});

test("#5995 the import marks its model, and its message names no reach", () => {
  const a = readFileSync(new URL("../src/components/blockModelActions.js", import.meta.url), "utf8");
  assert.match(a, /sgl\.sgridCells\(L, vals, effectiveMaxCells, \(v\) => wantsLogMean\(v, prop\.name\)\)/); assert.match(a, /tool: "GOCAD SGrid import"[^\n]* fill: "cells"/); assert.doesNotMatch(a, /within \{reach\} m/);
});

test("#5995 the terrain from the top of an SGrid, whole or merged to the budget: within half a grid block of its top on average, and a merged block's roof is not its top", () => {
  const slope = tan(17), top = (x) => 500 + slope * x, g = sgrid([NU, NV, NW], layers(top), "CELLS"), v = new Float64Array(g.smp.count).fill(1);
  const off = (cells, opt) => { const t = terrainFromBlockModel(cells, opt), z = t.elevations, e = []; for (let j = 0; j < t.gridH; j++) for (let i = 0; i < t.gridW; i++) e.push(z[j * t.gridW + i] - top(t.bbox[0] + i * (t.bbox[2] - t.bbox[0]) / (t.gridW - 1))); return e.reduce((a, b) => a + b, 0) / e.length; };
  const m = sgridCells(g.L, v, 5000).cells; assert.ok(Math.abs(off(g.cells, { byShare: true })) <= DZ / 2); assert.ok(Math.abs(off(m, { byShare: true })) <= DZ / 2, String(off(m, { byShare: true }))); assert.ok(off(m) > DZ, String(off(m)));
});
