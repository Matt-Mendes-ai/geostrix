// TASKS.csv #4108 — 3D Modelling results against known answers (synthetic data only). Each test is one row of the review's table:
// what a correct tool must give, checked on data whose answer is known by construction or by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, ESTIMATION_METHODS } from "../src/lib/estimation.js";
import { gradeTonnageTable, blocksInsideSolid } from "../src/lib/gradeTonnage.js";
import { meshVolume } from "../src/lib/unitVolumes.js";
import { marchingCubes } from "../src/lib/marchingCubes.js";
import { experimentalVariogram, fitVariogramModel, variogramModelValue } from "../src/lib/variogram.js";

const lcg = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// 20 vertical holes, 2 m samples: a lognormal background and a sharp rich lens (the data that gives kriging negative weights)
function skewedHoles() {
  const rnd = lcg(11), pts = [];
  for (let hx = 0; hx < 5; hx++) for (let hy = 0; hy < 4; hy++) {
    const x = hx * 60 + rnd() * 10, y = hy * 60 + rnd() * 10;
    for (let md = 1; md < 150; md += 2) {
      const z = 500 - md, lens = Math.abs(z - 430) < 6 && x > 50 && x < 200 ? 40 + 20 * rnd() : 0;
      pts.push({ x, y, z, value: +(Math.exp(-1 + 2.4 * (rnd() - 0.5)) + lens).toFixed(3), hole_id: `DH-${hx}${hy}`, length: 2 });
    }
  }
  return pts;
}
const BOX = { bounds: { xmin: -20, xmax: 280, ymin: -20, ymax: 220, zmin: 350, zmax: 500 }, cellSize: { dx: 20, dy: 20, dz: 10 }, searchRadius: 90, minSamples: 1, maxSamples: 24, minHoles: 1, maxBlocks: 400000 };

test("#4108 every estimation method keeps each block within the range of the samples", () => {
  const pts = skewedHoles(), v = pts.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v);
  for (const m of ESTIMATION_METHODS) {
    const r = estimateBlockModel(pts, { ...BOX, method: m.id, ...(m.id === "ok" ? { variogram: { model: "spherical", nugget: 0.1, sill: 1, range: 80 } } : {}) });
    assert.ok(r.cells.length > 1000, `${m.id}: ${r.cells.length} blocks`);
    for (const c of r.cells) assert.ok(c.value >= lo - 1e-9 && c.value <= hi + 1e-9, `${m.id}: a block at ${c.value} outside ${lo} .. ${hi}`);
  }
});

test("#4108 kriging never puts a block above the richest sample it used, and says how many it held down", () => {
  // three holes in a row, poor / middling / rich, and blocks past the rich one: a smooth (Gaussian) variogram carries the rise on past the
  // richest value through negative weights (unchecked, blocks came out above every sample; #4109)
  const pts = [];
  for (const [x, v] of [[0, 1], [20, 5], [40, 10]]) for (let md = 1; md < 60; md += 2) pts.push({ x, y: 0, z: 100 - md, value: v, hole_id: `DH-${x}`, length: 2 });
  const r = estimateBlockModel(pts, { bounds: { xmin: -10, xmax: 70, ymin: -10, ymax: 10, zmin: 40, zmax: 100 }, cellSize: { dx: 5, dy: 20, dz: 10 }, searchRadius: 80, minSamples: 1, maxSamples: 40, minHoles: 1,
    method: "ok", variogram: { model: "gaussian", nugget: 0.01, sill: 1, range: 60 } });
  let top = -Infinity; for (const c of r.cells) top = Math.max(top, c.value);
  assert.ok(top <= 10 + 1e-9, `a kriged block at ${top}, the richest sample 10`);
  assert.ok(r.okCounts.clampedHigh > 0 && r.okCounts.negativeWeights > 0, JSON.stringify(r.okCounts));
  // an ordinary variogram on the skewed holes needs no such clamp
  const ok = estimateBlockModel(skewedHoles(), { ...BOX, method: "ok", variogram: { model: "spherical", nugget: 0.1, sill: 1, range: 80 } });
  assert.equal(ok.okCounts.clampedHigh, 0);
});

test("#4108 grade-tonnage = blocks x volume x density x grade, by hand", () => {
  // three blocks, one of them a half block (coverage 0.5), density 2.5 t/m3, grades in %
  const cells = [
    { x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 5, value: 2 },
    { x: 10, y: 0, z: 0, dx: 10, dy: 10, dz: 5, value: 1 },
    { x: 20, y: 0, z: 0, dx: 10, dy: 10, dz: 5, value: 0.4, coverage: 0.5 },
  ];
  const [r0, r1] = gradeTonnageTable(cells, { cutoffs: [0.5, 0], density: 2.5, unit: "%" });
  // cut-off 0: volume 500 + 500 + 250 = 1250 m3; tonnes 3125; mean grade (2*500 + 1*500 + 0.4*250) / 1250 = 1.28 %; metal 3125 * 1.28 / 100 = 40 t
  assert.equal(r0.cutoff, 0); assert.equal(r0.blocks, 3); assert.equal(r0.volumeM3, 1250); assert.equal(r0.tonnes, 3125);
  assert.ok(Math.abs(r0.meanGrade - 1.28) < 1e-12); assert.ok(Math.abs(r0.metal - 40) < 1e-9);
  // cut-off 0.5: the half block drops out: 1000 m3, 2500 t at 1.5 %, 37.5 t of metal
  assert.equal(r1.blocks, 2); assert.equal(r1.volumeM3, 1000); assert.equal(r1.tonnes, 2500);
  assert.ok(Math.abs(r1.meanGrade - 1.5) < 1e-12); assert.ok(Math.abs(r1.metal - 37.5) < 1e-9);
  // g/t: metal in grams (1 g/t = 1 g per tonne)
  const [g] = gradeTonnageTable([{ ...cells[0], value: 3 }], { cutoffs: [0], density: 2.7, unit: "g/t" });
  assert.equal(g.tonnes, 1350); assert.ok(Math.abs(g.metal - 4050) < 1e-9);
});

// a closed axis-aligned box as a triangle mesh, outward-facing
function boxMesh([x0, y0, z0], [x1, y1, z1]) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { positions: Float64Array.from(p.flat()), indices: Uint32Array.from(f.flat()) };
}

test("#4108 volumes of known solids: a box exactly, a sphere from its field within 2 %, blocks inside a solid by their share", () => {
  const b = boxMesh([430000, 7008000, 1000], [430090, 7008060, 1030]); // UTM-sized: the volume must not lose its precision there
  assert.ok(Math.abs(meshVolume(b.positions, b.indices) - 90 * 60 * 30) < 1e-3);
  // a sphere of radius 40 m as the 0 level of r - 40 on a 2 m lattice
  const n = 50, s = 2, c = (n - 1) * s / 2, vals = new Float64Array(n * n * n);
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) vals[i + n * (j + n * k)] = 40 - Math.hypot(i * s - c, j * s - c, k * s - c);
  const mc = marchingCubes(vals, n, n, n, 0, { spacing: { x: s, y: s, z: s } });
  const pos = Float64Array.from(mc.vertices.flat()), idx = Uint32Array.from(mc.faces.flat());
  const vs = Math.abs(meshVolume(pos, idx)), want = (4 / 3) * Math.PI * 40 ** 3;
  assert.ok(Math.abs(vs - want) / want < 0.02, `sphere ${vs.toFixed(0)} m3 vs ${want.toFixed(0)}`);
  // 10 m blocks against a box from 5 to 95 m: the edge blocks are half inside, and the share count gives the box's own 90^3 m3
  const cells = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) for (let k = 0; k < 10; k++) cells.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: 5 + 10 * k, dx: 10, dy: 10, dz: 10, value: 1 });
  const box = boxMesh([0.001, 0.001, 0.001], [95, 95, 95]);
  const ins = blocksInsideSolid(cells, box.positions, box.indices, { mode: "share", samples: 2 });
  const [row] = gradeTonnageTable(ins.cells, { cutoffs: [0], density: 1, unit: "%" });
  assert.ok(Math.abs(row.volumeM3 - 95 ** 3) / 95 ** 3 < 0.01, `${row.volumeM3} vs ${95 ** 3}`);
});

test("#4108 the variogram of a field with a known spherical model gives that model back", () => {
  // Cholesky simulation of a Gaussian field (nugget 0.1, sill 1, range 60 m) on 30 vertical holes 35 m apart, 4 m samples
  const TRUE = { model: "spherical", nugget: 0.1, sill: 1, range: 60 };
  const pts = [];
  for (let hx = 0; hx < 6; hx++) for (let hy = 0; hy < 5; hy++) for (let k = 0; k < 25; k++) pts.push({ x: hx * 35, y: hy * 35, z: -k * 4, hole_id: `SYN-${hx}${hy}` });
  const n = pts.length, L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = i === j ? TRUE.sill : TRUE.sill - variogramModelValue(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z), TRUE);
    for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * n + j];
  }
  const rnd = lcg(7), gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const fits = [];
  for (let r = 0; r < 6; r++) {
    const z = Array.from({ length: n }, gauss);
    const p = pts.map((q, i) => { let s = 0; for (let k = 0; k <= i; k++) s += L[i * n + k] * z[k]; return { ...q, value: s }; });
    fits.push(fitVariogramModel(experimentalVariogram(p, { lagDistance: 8, nLags: 15 }).bins, { model: "spherical" }));
  }
  const med = (k) => fits.map((f) => f[k]).sort((a, b) => a - b)[fits.length >> 1];
  assert.ok(med("range") > 45 && med("range") < 80, `range ${med("range")} (true 60)`);
  assert.ok(med("sill") > 0.8 && med("sill") < 1.25, `sill ${med("sill")} (true 1)`);
  assert.ok(med("nugget") >= 0 && med("nugget") < 0.25, `nugget ${med("nugget")} (true 0.1)`);
});

test("#4111 a Gaussian variogram gets a nugget of at least 1 % of the sill: it kriges instead of falling back to IDW for every block, and says so", async () => {
  const pts = skewedHoles();
  const r = estimateBlockModel(pts, { ...BOX, method: "ok", variogram: { model: "gaussian", nugget: 0, sill: 1, range: 80 } });
  assert.equal(r.okCounts.fallbackIdw, 0, JSON.stringify(r.okCounts)); assert.ok(r.okCounts.kriged > 1000);
  const { readFileSync } = await import("node:fs");
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(src("src/lib/estimation.js"), /export const GAUSSIAN_MIN_NUGGET = 0\.01;/);
  const note = 'tr("Gaussian: nugget at least 1% of the sill.")';
  // said where the model is chosen (the select's tooltip when Gaussian is picked)
  assert.ok(src("src/components/GradeEstimationModal.jsx").includes(`title={vgModel === "gaussian" ? ${note} : undefined`));
  assert.ok(src("src/modules/viewer/panes/GradeShellPane.jsx").includes(`title={numericVariogram.model === "gaussian" ? ${note} : undefined`));
});
