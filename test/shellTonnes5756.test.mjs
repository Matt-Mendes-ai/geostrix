// TASKS.csv #5756 — a "Shell at this range" of a model with a density per block: the shell's tonnes came from the one density typed for it, Grade-tonnage's from each block's.
// They are the blocks' own now, and a density typed for the shell still wins. Made-up models of two densities.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { keptDensities, densityFromModel } from "../src/lib/densityFromModel.js";
import { blockModelLattice } from "../src/lib/estimationMeta.js";
import { shellTonnes } from "../src/lib/shellTonnes.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const within = (a, lo, hi) => a >= lo && a <= hi;
const grid = (nx, ny, nz, of) => {
  const cells = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ x: 500005 + i * 10, y: 6200005 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, ...of(i, j, k) });
  return { id: "m1", name: "Model A", property: "Zn", cells };
};
const rho = (i) => (i < 5 ? 2.6 : 4.1); // half of the body in each
const inBody = (i, j, k) => [i, j, k].every((a) => within(a, 2, 7));
const plain = grid(10, 10, 10, (i, j, k) => ({ value: inBody(i, j, k) ? 5 : 1, ...(k === 7 && inBody(i, j, k) ? { coverage: 0.5 } : {}) }));
const densities = grid(10, 10, 10, (i) => ({ value: rho(i) }));
const by = densityFromModel(densities.cells, blockModelLattice(plain)).of;
const kept = { ...plain, cells: keptDensities(plain.cells, { of: by }).cells };
const made = (model, { lo, hi = Infinity, largestOnly = false }) => {
  const r = voxelShell(model, { lo, hi, largestOnly });
  const { volumeM3, params } = shellRecord(model, { lo, hi }, r, largestOnly && r.bodies > 1);
  return { id: "s1", name: "shell", type: "geophysical_shell", params: { ...params, volumeM3: Math.round(volumeM3) } };
};
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.abs(b), `${a} and ${b}`);

test("two densities and a partial layer: the tonnes of Grade-tonnage at the same range", () => {
  const [row] = gradeTonnageTable(plain.cells, { cutoffs: [3], densityOf: by }), t = shellTonnes(made(plain, { lo: 3 }), [kept]);
  near(t.tonnes, row.tonnes);
  near(t.tonnes, 99000 * (2.6 + 4.1));
  assert.deepEqual([t.min, t.max, t.none], [2.6, 4.1, 0]);
  near(t.mean, 3.35);
});
test("the densities kept after the shell was made count: it was made from the model without them", () => {
  assert.equal(shellTonnes(made(plain, { lo: 3 }), [plain]), null);
  assert.ok(shellTonnes(made(plain, { lo: 3 }), [kept]));
});
test("a block with no density: no tonnes for it, and counted, as in Grade-tonnage", () => {
  const some = { ...plain, cells: kept.cells.map((c, n) => { if (n % 10 !== 3) return c; const { density: _d, ...rest } = c; return rest; }) };
  const [row] = gradeTonnageTable(some.cells, { cutoffs: [3], densityOf: (c) => c.density ?? null }), t = shellTonnes(made(some, { lo: 3 }), [some]);
  near(t.tonnes, row.tonnes);
  assert.equal(t.none, row.noDensityBlocks);
  assert.equal(t.none, 36);
});
test("Largest body only: that body's blocks", () => {
  const two = grid(14, 9, 9, (i, j, k) => ({ value: [i, j, k].every((a) => within(a, 2, 6)) || (within(i, 10, 11) && within(j, 3, 4) && within(k, 3, 4)) ? 5 : 1, density: rho(i) }));
  const t = shellTonnes(made(two, { lo: 3, largestOnly: true }), [two]);
  near(t.tonnes, 1000 * 25 * (3 * 2.6 + 2 * 4.1));
  near(shellTonnes(made(two, { lo: 3 }), [two]).tonnes, 1000 * (25 * (3 * 2.6 + 2 * 4.1) + 8 * 4.1));
});
test("none given: the shell sculpted or cut, its model changed or gone, or another kind of surface", () => {
  const s = made(plain, { lo: 3 }), other = { ...kept, cells: kept.cells.map((c, i) => (i === 222 ? { ...c, value: 1 } : c)) };
  assert.equal(shellTonnes({ ...s, params: { ...s.params, manuallyEdited: true } }, [kept]), null);
  assert.equal(shellTonnes({ ...s, params: { ...s.params, truncatedBy: [{ cutter: "Topography" }] } }, [kept]), null);
  assert.equal(shellTonnes(s, [other]), null);
  assert.equal(shellTonnes(s, []), null);
  assert.equal(shellTonnes({ params: { tool: "grade shell" } }, [kept]), null);
});
test("the card shows them while no density is typed, and names the source either way; the file too", () => {
  const card = src("../src/modules/viewer/SurfaceTonnage.jsx");
  assert.match(card, /own = useMemo\(\(\) => shellTonnes\(s, voxelModels\)/);
  assert.match(card, /used\?\.typed \? computeTonnage\(volumeM3, used\.typed\) : own\?\.tonnes/);
  assert.match(src("../src/modules/viewer/exportSurface.js"), /shellTonnes\(surf, voxelModels\)/);
  const lines = (x) => provenanceLines("shell", { tool: "shell of a block model at a value range (marching cubes)" }, x).join("\n");
  assert.match(lines({ volumeM3: 198000, blockTonnes: { tonnes: 663300, mean: 3.35, min: 2.6, max: 4.1, none: 0 } }), /Tonnage: 663300 t, each block at its own density in the block model \(2\.6 to 4\.1, mean 3\.35 t\/m3\)/);
  assert.match(lines({ volumeM3: 198000, blockTonnes: { tonnes: 1, mean: 3, min: 3, max: 3, none: 36 } }), /36 block\(s\) with no density left out/);
});
