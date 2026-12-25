// TASKS.csv #5758 — Undrilled zones counted a shell's partly filled blocks as whole ones: 216,000 m³ beside the shell's own 198,000 m³. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voxelShell, shellRecord } from "../src/lib/voxelShell.js";
import { undrilledZones, shellOwnCells, shellOrigin, shellFills } from "../src/lib/undrilledZones.js";
import { shellFigure } from "../src/lib/shellVolume.js";

const within = (a, lo = 2, hi = 7) => a >= lo && a <= hi;
const modelOf = (share, value = (i, j, k) => ([i, j, k].every((a) => within(a)) ? 5 : 1)) => {
  const cells = [];
  for (let k = 0; k < 10; k++) for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { const f = share(i, j, k); cells.push({ x: 500005 + i * 10, y: 6200005 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, value: value(i, j, k), ...(f < 1 ? { coverage: f } : {}) }); }
  return { id: "m1", name: "Model A", cells };
};
const half = modelOf((i, j, k) => (k === 7 ? 0.5 : 1)); // the top layer of the body half filled
const shellOf = (m, o = {}) => { const r = voxelShell(m, { lo: 3, ...o }), { params } = shellRecord(m, { lo: 3, hi: Infinity }, r, !!o.largestOnly && r.bodies > 1); return { id: "s1", name: "shell", positions: r.positions, indices: r.indices, params }; };
const run = (u, models, traces = [], more = {}) => undrilledZones({ solid: u, traces, coverM: 20, minZoneM3: 0, ...shellOwnCells(u), origin: shellOrigin(u, models), fills: shellFills(u, models), ...more });
const volume = (r) => r.unitCells * r.cellVolume;
const hole = (x, y) => [[{ x, y, z: 400 }, { x, y, z: 0 }]];

test("no hole: the unit and its one zone hold what the shell does", () => {
  const u = shellOf(half), r = run(u, [half]);
  assert.equal(shellFigure(u).m3, 198000);
  assert.equal(volume(r), 198000);
  assert.equal(r.coveredCells, 0);
  assert.equal(r.zones.length, 1);
  assert.ok(Math.abs(r.zones[0].volumeM3 - 198000) < 1e-3);
  assert.equal(r.zones[0].cells, 216, "drawn by all its blocks");
});
test("a hole down one corner: covered and not covered add up, and only the half filled layer differs from full blocks", () => {
  const full = modelOf(() => 1), at = hole(500035, 6200035), a = run(shellOf(half), [half], at), b = run(shellOf(full), [full], at);
  assert.ok(Math.abs((a.coveredCells + a.uncoveredCells) * a.cellVolume - 198000) < 1e-6);
  assert.equal(volume(b), 216000);
  assert.ok(Math.abs(a.uncoveredCells - (b.uncoveredCells * 5.5) / 6) < 1e-3, "a vertical hole covers every layer alike");
  const sum = a.zones.reduce((s, z) => s + z.volumeM3, 0) + a.ignored.cells * a.cellVolume;
  assert.ok(Math.abs(sum - a.uncoveredCells * a.cellVolume) < 1e-3, "the zones add up");
  assert.deepEqual([...a.block.ids], [...b.block.ids], "the same blocks are drawn");
});
test("above the ground: left out by their filled share", () => {
  const r = run(shellOf(half), [half], [], { groundAt: () => 170 });
  assert.equal(volume(r), 180000);
  assert.equal(r.aboveGroundCells * r.cellVolume, 18000);
});
test("the filled shares are used only where they are known: else whole blocks as before", () => {
  const u = shellOf(half), moved = { ...half, cells: half.cells.map((c, i) => (i === 222 ? { ...c, value: 1 } : c)) };
  assert.ok(shellFills(u, [half]).length === 36 * 4);
  assert.equal(shellFills(u, [moved]), null);
  assert.equal(shellFills(u, []), null);
  assert.equal(shellFills({ ...u, params: { ...u.params, coarsened: true } }, [half]), null);
  assert.equal(shellFills(shellOf(modelOf(() => 1)), [modelOf(() => 1)]), null);
  assert.equal(shellFills({ params: { tool: "grade shell" } }, [half]), null);
  assert.ok(shellFills({ ...u, params: { ...u.params, manuallyEdited: true } }, [half]), "sculpted: the blocks still inside it are as full as they were");
});
test("the pane gives them while the blocks are the shell's own, not a typed size", () => {
  const p = readFileSync(new URL("../src/components/UndrilledZonesPane.jsx", import.meta.url), "utf8");
  assert.match(p, /fills: own && !\(Number\(cellText\) > 0\) && !\(Number\(cellZText\) > 0\) \? shellFills\(unit, voxelModels\) : null/);
});
