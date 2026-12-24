// TASKS.csv #5395 — the 3D DC / IP inversion's block model has no gaps between the lines and no steps under them
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aboveTarget, voxel3dModels } from "../src/lib/dcip3d.js";
import { voxelCellShown } from "../src/lib/viewer/geomath.js";
import { investigationDepth } from "../src/lib/dcip3dBlock.js";

const CORE = 10, DEPTH = 80, LINES = [0, 160];
const rho = (x) => 100 + x, charge = (z) => -z / 10;

// a small octree as the engine returns it: CORE cells by the lines, twice, four and eight times that away from them
function octree(sx = 0, sy = 0) {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [] };
  const dist = (y, z) => Math.min(...LINES.map((ly) => Math.hypot(y - ly, z)));
  const add = (x, y, z, h) => {
    if (h > CORE && dist(y, z) < h) { for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) add(x + (i * h) / 4, y + (j * h) / 4, z + (k * h) / 4, h / 2); return; }
    c.x.push(x + sx); c.y.push(y + sy); c.z.push(z); c.dx.push(h); c.dy.push(h); c.dz.push(h);
    c.resistivity.push(rho(x)); c.chargeability.push(charge(z)); c.support.push(Math.exp(-dist(y, z) / 30));
  };
  for (let x = -200; x < 400; x += 80) for (let y = -200; y < 360; y += 80) for (const z of [-40, -120, -200]) add(x + 40, y + 40, z, 80);
  const readings = [];
  for (const ly of LINES) for (let x = 0; x <= 200 - 3 * CORE; x += CORE) readings.push([x, ly, 0, x + CORE, ly, 0, x + 2 * CORE, ly, 0, x + 3 * CORE, ly, 0].map((v, i) => v + (i % 3 === 0 ? sx : i % 3 === 1 ? sy : 0)));
  return { result: { cells: c, mesh: { core: CORE, depth: DEPTH } }, request: { readings, topo: [], mesh: { core: CORE, depth: DEPTH } } };
}

const fields = [["resistivity", "dc", "Resistivity (ohm·m)", "rho"], ["chargeability", "ip", "Chargeability (mV/V)", "ip"]];
const make = (o, kinds, cut = 0.05) => voxel3dModels(o.result, { cut, maxCell: 2 * CORE, request: o.request, kinds, fields, params: { interpretation: "x" } });
const columns = (cells) => {
  const m = new Map();
  for (const c of cells) { const k = `${c.x}|${c.y}`; if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  return m;
};

test("#5395 extrapolated: one cell size, every column inside the lines filled from the ground to a flat bottom", () => {
  const [r, ip] = make(octree(), ["extrapolated"]);
  for (const { model } of [r, ip]) {
    assert.equal(new Set(model.cells.map((c) => `${c.dx}x${c.dy}x${c.dz}`)).size, 1);
    const cols = columns(model.cells), { dx, dy, dz } = model.cells[0];
    assert.deepEqual([dx, dy, dz], [CORE, CORE, CORE / 2]); // the mesh's finest, while the block fits the budget
    for (const list of cols.values()) {
      assert.equal(list.length, DEPTH / (CORE / 2));
      assert.equal(Math.min(...list.map((c) => c.z - c.dz / 2)), -DEPTH);
      assert.equal(Math.max(...list.map((c) => c.z + c.dz / 2)), 0);
    }
    // no column missing in the area between the lines
    const inside = [...cols.values()].map((l) => l[0]).filter((c) => c.x > 0 && c.x < 200 && c.y > 0 && c.y < 160);
    assert.equal(inside.length, (200 / dx) * (160 / dy));
  }
});

test("#5395 the coarse cells are interpolated, not copied as steps", () => {
  const [r] = make(octree(), ["extrapolated"]);
  const inner = r.model.cells.filter((c) => c.x > 20 && c.x < 180 && c.y > 0 && c.y < 160);
  // the field is linear in x: piecewise-constant 40 m cells would be 20 off, and step by 40 between neighbours
  for (const c of inner) assert.ok(Math.abs(c.value - rho(c.x)) < 12, `${c.value} at ${c.x},${c.y},${c.z}`);
});

test("#5395 observed: the depth of investigation is smooth and every cell of it is drawn", () => {
  const [obs] = make(octree(), ["observed"]);
  assert.ok(obs.model.cells.length > 0);
  for (const c of obs.model.cells) assert.ok(voxelCellShown(obs.model, c), "a kept cell is hidden");
  const cols = columns(obs.model.cells), bottom = (l) => Math.min(...l.map((c) => c.z - c.dz / 2));
  for (const list of cols.values()) {
    const { x, y } = list[0];
    assert.equal(list.length, -bottom(list) / (CORE / 2), "a hole in a column"); // unbroken from the ground down
    for (const k of [`${x + 2 * CORE}|${y}`, `${x}|${y + 2 * CORE}`]) if (cols.has(k)) assert.ok(Math.abs(bottom(cols.get(k)) - bottom(list)) <= 2 * CORE);
  }
  // shallower between the lines than under them
  const at = (y) => Math.min(...obs.model.cells.filter((c) => Math.abs(c.y - y) <= CORE).map((c) => c.z));
  assert.ok(at(0) < at(80));
});

test("#5395 smoothing evens the floor without eating into a narrow band under a line, and fills an enclosed hole", () => {
  // columns 10 wide: a strip 3 columns across reaches 4 cells deep, nothing beside it; one column inside a second strip has none
  const columns = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const n = j >= 1 && j <= 3 ? 4 : j >= 5 && j <= 7 && !(i === 4 && j === 6) ? 4 : 0;
    columns.push({ i, j, x: i * 20, y: j * 20, ground: 0, cells: Array.from({ length: 8 }, (_, k) => ({ z: -5 - 10 * k, support: k < n ? 1 : 0, values: {} })) });
  }
  const depth = investigationDepth({ dz: 10, columns }, 0.5), at = (i, j) => depth[i * 9 + j];
  assert.deepEqual([at(4, 2), at(4, 1), at(4, 3), at(0, 5)], [40, 40, 40, 40]); // the edges of a strip keep their depth
  assert.equal(at(4, 6), 40); // the hole inside one
  assert.deepEqual([at(4, 0), at(4, 8)], [0, 0]); // and nothing spreads beside it
});

test("#5395 nothing is cut off by the colour range, and the model says what lies between the lines", () => {
  for (const { model } of make(octree(), ["observed", "extrapolated"])) {
    for (const c of model.cells) assert.ok(c.value >= model.threshold && c.value <= model.rangeMax);
    assert.match(model.params.interpretation, /Between the survey lines the values are the inversion's smoothing, not data/);
  }
});

test("#5395 the block is the same wherever the survey is, and a fine cell is coarsened to stay in budget", () => {
  // TASKS.csv #4975: which cells count does not depend on where the mesh sits
  for (const kind of ["observed", "extrapolated"]) {
    const a = make(octree(), [kind])[0].model.cells, b = make(octree(500000.25, 6000000.5), [kind])[0].model.cells;
    assert.equal(a.length, b.length);
    assert.deepEqual(b.map((c) => Math.round(c.value * 100)), a.map((c) => Math.round(c.value * 100)));
  }
  const o = octree();
  const [small] = voxel3dModels(o.result, { cut: 0.05, request: o.request, kinds: ["extrapolated"], fields, params: {}, maxCells: 500 });
  assert.ok(small.model.cells.length <= 500 && small.model.cells[0].dx > 2 * CORE);
});

test("#5395 the model's own note says where the depth of investigation was cut, or that it was not", () => {
  const [obs, ext] = make(octree(), ["observed", "extrapolated"], 0.05);
  assert.match(obs.model.params.voxel, /cut at the depth of investigation \(support 0\.05\)/);
  assert.match(ext.model.params.voxel, /not cut at the depth of investigation/);
});

test("#5395 the merged-lines model opens with every block shown, and its panel no longer says otherwise", () => {
  const s = readFileSync(new URL("../src/components/DcipMergePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /threshold: lo, opacity: 0\.85,/);
  assert.doesNotMatch(s, /p75|top quarter/);
});

test("#5395 too many of the finest cells: 2 x core ones, as the mesh has them under the lines", () => {
  const o = octree();
  const [full] = make(o, ["extrapolated"]);
  const [less] = voxel3dModels(o.result, { cut: 0.05, request: o.request, kinds: ["extrapolated"], fields, params: {}, maxCells: full.model.cells.length - 1 });
  assert.deepEqual([less.model.cells[0].dx, less.model.cells[0].dz], [2 * CORE, CORE]);
});

test("#5395 a run that ends above its target is told apart, with the finer cell to try", () => {
  const run = (dc, ip) => ({ phi_d: dc, target: 100, reachedTarget: dc <= 105, ...(ip ? { ip: { phi_d: ip, target: 100, reachedTarget: ip <= 105 } } : {}) });
  assert.deepEqual(aboveTarget(run(170, 91), 100), { m: 50 });
  assert.deepEqual(aboveTarget(run(90, 130), 50), { m: 25 }); // the IP fit too
  assert.equal(aboveTarget(run(104, 74), 100), null); // within the engine's own tolerance
  assert.deepEqual(aboveTarget(run(170), 8), { m: null }); // no finer cell to offer
});

test("#5395 a run that makes both shows the extrapolated block and hides the observed one, names as before", () => {
  const both = make(octree(), ["observed", "extrapolated"]);
  assert.deepEqual(both.map((m) => [m.model.name, m.model.visible]), [["rho", false], ["rho, extrapolated to the model depth", undefined], ["ip", false], ["ip, extrapolated to the model depth", false]]); // #5601: one property shown at a time
  assert.equal(make(octree(), ["observed"])[0].model.visible, undefined); // alone, it is shown
  for (const file of ["Dcip3dPanel.jsx", "Dcip3dArrayPanel.jsx"]) assert.match(readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8"), /voxObserved: true, voxExtrapolated: true/, file);
});
