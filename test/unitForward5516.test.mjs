// TASKS.csv #5516 — the gravity / magnetic response of an imported block model: what is sent to the engine for its blocks, a density a rock unit. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { guessBlockModelMapping, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { geoh5FixtureBytes } from "./helpers/geoh5Fixture.mjs";
import { categoricalModels, forwardModels, unitChoices, unitModel, unitShares, modelUnits, unitMedians, cellLocator, modelBody, saysAir, typedValues, typedColumn, typedElsewhere, withTyped } from "../src/lib/geologyForward.js";
import { terrainElevationAt } from "../src/lib/inversion.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectXY } from "../src/lib/reproject.js";

const X0 = 500000, Y0 = 6200000, LABELS = { Andesite: 1, Basalt: 2, Sulphide: 3 }, DENSITY = { Andesite: 2.7, Basalt: 2.95, Sulphide: 4.1, Air: 0 };
const csv = (rows, max = 1e6) => { const [m] = importBlockModelAttrs(rows, "made_up", guessBlockModelMapping(Object.keys(rows[0]), rows).mapping, ["AU"], max); return { id: "v1", name: "made_up (AU)", source: "csv", cells: m.cells, rockUnits: m.rockUnits }; };
// n x n x n blocks of 10 m from z = 0, the top at 10 n
const grid = (n, over) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) out.push({ X: X0 + i * 10 + 5, Y: Y0 + j * 10 + 5, Z: k * 10 + 5, ...over(i, j, k, i * n * n + j * n + k) }); return out; };
// the way GeoStrix has had since #760: a model whose cells ARE units
const own = (rows, size = 10) => ({ id: "own", name: "own", source: "gempy", colorMode: "discrete", valueLabels: Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [v, k])), cells: rows.map((r) => ({ x: r.X, y: r.Y, z: r.Z, dx: r.DX ?? size, dy: r.DY ?? size, dz: r.DZ ?? size, value: LABELS[r.LITH] })) });
const props = (m, by = DENSITY) => Object.fromEntries(modelUnits(m).map((u) => [u.value, by[u.label]]));
const sorted = (cells) => cells.map((c) => c.map((v) => +v.toFixed(6)).join(",")).sort();
const flat = (z) => () => z;
const rock = (i, j, k) => (k === 3 && i > 1 && j > 1 ? "Sulphide" : i < 3 ? "Andesite" : "Basalt");

test("#5516 an imported model sends what the same blocks as GeoStrix's own units send", () => {
  const rows = grid(6, (i, j, k, t) => ({ AU: k < 2 ? "" : 0.1 + t * 0.013, LITH: rock(i, j, k) })), m = csv(rows), v = unitModel(m, "LITH"), w = own(rows);
  const a = modelBody(v, props(v), 2.7), b = modelBody(w, props(w), 2.7);
  assert.ok(b.cells.length > 50);
  assert.deepEqual(sorted(a.cells), sorted(b.cells), "with the 72 blocks that have no grade");
  assert.deepEqual(a.units, b.units);
});

test("#5516 so does a sub-blocked model with a gap; and one that was merged keeps the mass of its blocks", () => {
  const rows = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    if (i === 5 && j === 5) continue;
    if (i === 2) for (let a = 0; a < 8; a++) rows.push({ X: X0 + i * 20 + (a & 1 ? 15 : 5), Y: Y0 + j * 20 + (a & 2 ? 15 : 5), Z: a & 4 ? 15 : 5, DX: 10, DY: 10, DZ: 10, AU: 1.23 + a / 100, LITH: a & 1 ? "Sulphide" : "Andesite" });
    else rows.push({ X: X0 + i * 20 + 10, Y: Y0 + j * 20 + 10, Z: 10, DX: 20, DY: 20, DZ: 20, AU: 0.51 + i, LITH: i > 2 ? "Basalt" : "Andesite" });
  }
  const m = csv(rows), v = unitModel(m, "LITH"), w = own(rows), mass = (c) => c.reduce((s, r) => s + r[3] * r[4] * r[5] * r[6], 0);
  const a = modelBody(v, props(v), 2.7), b = modelBody(w, props(w), 2.7);
  assert.deepEqual(sorted(a.cells), sorted(b.cells));
  // one unit everywhere: merging moves no mass, the gap stays the rock around it
  const same = csv(rows.map((r) => ({ ...r, LITH: "Sulphide" })), 12), s = unitModel(same, "LITH"), full = 1.4 * rows.reduce((n, r) => n + r.DX * r.DY * r.DZ, 0);
  assert.ok(s.cells.length <= 12 && s.cells.some((c) => c.coverage < 1));
  assert.ok(Math.abs(mass(modelBody(s, props(s), 2.7).cells) / full - 1) < 1e-6);
});

test("#5516 a geoh5 block model's reference data are its units, each in its own block; without them, and turned, as before", async () => {
  const read = async (o) => { const b = await geoh5FixtureBytes(o); return (await geoh5ToProjectObjects(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 1e6)).voxelModels.find((m) => m.name === "Resistivity (Rho)"); };
  const bare = await read({}), m = await read({ blockUnits: true }), v = unitModel({ ...m, id: "g" }, "Lith");
  assert.deepEqual(bare.rockUnits.columns.map((c) => [c.name, c.kind]), [["Rho", "codes"]], "12 whole numbers could be codes"); assert.deepEqual(m.cells, bare.cells);
  assert.deepEqual(modelUnits(v).map((u) => [u.label, u.cells]), [["Andesite", 4], ["Basalt", 7]]);
  for (const c of v.cells) assert.equal(v.valueLabels[c.value] ?? "", c.x > 1020 ? "Andesite" : c.x < 1010 && c.y < 2010 && c.z > 295 ? "" : "Basalt", `${c.x} ${c.y} ${c.z}`);
  const turned = await read({ blockUnits: true, blockRotation: 30 });
  assert.equal(turned.rockUnits.rotated, true); assert.equal(unitModel(turned, "Lith"), null);
});

test("#5516 blocks without a unit are the background until they are given a value", () => {
  const rows = grid(4, (i, j, k, t) => ({ AU: 1 + t * 0.013, LITH: k === 0 ? "" : "Basalt" })), v = unitModel(csv(rows), "LITH");
  assert.deepEqual(modelUnits(v).map((u) => [u.label, u.cells]), [["Basalt", 48]]);
  const s = unitShares(v); assert.equal(s.none.cells, 16); assert.ok(Math.abs(s.none.share - 0.25) < 1e-12 && Math.abs(s.by[1] - 0.75) < 1e-12);
  assert.equal(modelBody(v, { 1: 2.95 }, 2.7).cells.length, 48);
  const b = modelBody(v, { 1: 2.95 }, 2.7, { none: 2.6 });
  assert.equal(b.cells.length, 64);
  assert.deepEqual([...new Set(b.cells.filter((c) => c[2] === 5).map((c) => +c[6].toFixed(9)))], [-0.1]);
});

test("#5516 air: nothing above the terrain, 0 less the background under it, cut at the ground; nothing without a terrain", () => {
  // the ground at 48 m; a pit's air down to 20 m in the middle; the top two layers all air
  const rows = grid(6, (i, j, k, t) => ({ AU: k > 3 ? "" : 1 + t * 0.013, LITH: k > 3 || (k > 1 && i > 1 && i < 4 && j > 1 && j < 4) ? "Air" : "Andesite" })), v = unitModel(csv(rows), "LITH");
  const air = new Set(modelUnits(v).filter((u) => u.label === "Air").map((u) => u.value)), p = { [modelUnits(v).find((u) => u.label === "Andesite").value]: 2.9 };
  assert.match(modelBody(v, p, 2.7).problem, /missing: Air/, "air is never taken for granted");
  const b = modelBody(v, p, 2.7, { air, groundAt: flat(48) }), holes = b.cells.filter((c) => c[6] < 0), top = (c) => c[2] + c[5] / 2;
  assert.ok(holes.every((c) => c[6] === -2.7 && top(c) <= 48 + 1e-9), "never above the ground: the engine would call it rock it lost");
  const volume = holes.reduce((n, c) => n + c[3] * c[4] * c[5], 0);
  assert.equal(volume, 4 * 100 * 20 + 36 * 100 * 8, "the pit under 40 m, and all of the layer from 40 m to the ground");
  // the ground at 43 m: the layer of 40 to 50 m has its centre above it, so its lowest 3 m are the steps of the blocks, not a hole
  assert.equal(modelBody(v, p, 2.7, { air, groundAt: flat(43) }).cells.filter((c) => c[6] < 0).reduce((n, c) => n + c[3] * c[4] * c[5], 0), 4 * 100 * 20, "only the pit");
  assert.equal(b.cells.length - holes.length, 36 * 4 - 8);
  assert.deepEqual(b.units.find((u) => u.label === "Air"), { label: "Air", cells: 80, value: 0, contrast: -2.7 });
  for (const ground of [null, () => NaN]) assert.ok(modelBody(v, p, 2.7, { air, groundAt: ground }).cells.every((c) => c[6] > 0), "no ground there: no air");
  // the result names air as a contrast only when some of it was sent
  const said = (o) => modelBody(v, p, 2.7, { air, ...o }).units.find((u) => u.label === "Air");
  for (const o of [{}, { groundAt: () => NaN }, { groundAt: flat(0) }]) assert.deepEqual(said(o), { label: "Air", cells: 80, value: 0, contrast: -2.7, left: true }, "all of it left out");
  assert.equal(said({ groundAt: flat(48) }).left, undefined);
});

test("#5516 air by its name is only suggested", () => {
  for (const w of ["Air", "AIR", "air_block", "Void", "open stope", "STOPES", "aire", "Vacío", "هواء"]) assert.ok(saysAir(w) || w === "air_block", w);
  for (const w of ["Dairy schist", "Fairfield Fm", "Stopenberg", "Andesite", "0", "Avoidance"]) assert.ok(!saysAir(w), w);
});

test("#5516 which models can be used, and why a column cannot", () => {
  const rows = grid(5, (i, j, k, t) => ({ AU: 1 + t * 0.013, ROCK: [10, 20][i % 2], LITH: rock(i, j, k) })), m = csv(rows), old = { id: "old", name: "old", source: "csv", cells: m.cells };
  const inversion = { id: "inv", source: "simpeg", cells: m.cells };
  assert.deepEqual(forwardModels([m, old, inversion, own(rows)]).map((x) => x.id), ["v1", "old", "own"]);
  assert.deepEqual(categoricalModels([m, old]), []);
  assert.deepEqual(unitChoices(m).map((c) => [c.name, c.n, c.kind]), [["ROCK", 2, "codes"], ["LITH", 3, "text"], ["AU", 125, undefined]]);
  assert.deepEqual(unitChoices(old), []); assert.equal(unitChoices(own(rows)), null);
  assert.equal(unitModel(m, "AU"), null); assert.equal(unitModel(old, "LITH"), null); assert.equal(unitModel(m, ""), null);
  assert.deepEqual(modelUnits(unitModel(m, "ROCK")).map((u) => u.label), ["10", "20"]);
  assert.equal(unitModel(m, "ROCK"), unitModel(m, "ROCK"), "made once");
});

test("#5516 the logs' medians in an imported model's units, and on a sub-blocked one the same as cell by cell", () => {
  const cells = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { if (i === 4) for (let a = 0; a < 4; a++) cells.push({ x: i * 20 + (a & 1 ? 15 : 5), y: 10, z: k * 20 + (a & 2 ? 15 : 5), dx: 10, dy: 20, dz: 10, value: 1 + (a & 1) }); else cells.push({ x: i * 20 + 10, y: 10, z: k * 20 + 10, dx: 20, dy: 20, dz: 20, value: 1 + ((i + k) % 3) }); }
  const pts = Array.from({ length: 900 }, (_, n) => [(n * 37.3137) % 175, (n * 7.7171) % 24, (n * 11.1319) % 170, (n % 91) / 10]).slice(1), m = { column: "L", cells, valueLabels: { 1: "a", 2: "b", 3: "c" } }, at = cellLocator(cells), by = {};
  for (const [x, y, z, v] of pts) { const c = at(x, y, z); if (c >= 0) (by[cells[c].value] ||= []).push(v); }
  const got = unitMedians(m, pts);
  assert.deepEqual(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.n])), Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])));
  for (const k in by) { const s = by[k].sort((a, b) => a - b), h = s.length >> 1; assert.equal(got[k].median, s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2); }
  const none = unitModel(csv(grid(4, (i, j, k, t) => ({ AU: 1 + t * 0.013, LITH: k ? "Basalt" : "" }))), "LITH");
  assert.deepEqual(unitMedians(none, [[X0 + 5, Y0 + 5, 5, 9], [X0 + 5, Y0 + 5, 15, 3]]), { 1: { median: 3, n: 1 } }, "a sample in a block without a unit is nobody's");
});

test("#5516 what is typed is kept a model, column and method; another model's values are only offered", () => {
  const a = { id: "a", name: "A" }, b = { id: "b", name: "B" };
  let list = withTyped(undefined, a, "LITH", "grav", { units: { Andesite: "2.7" } });
  list = withTyped(list, a, "LITH", "grav", { units: { Basalt: "2.95", Air: "air" }, background: "2.67" });
  list = withTyped(list, a, "LITH", "mag", { units: { Basalt: "0.02" } });
  assert.equal(list.length, 2);
  assert.deepEqual(typedValues(list, a, "LITH", "grav"), { id: "a", model: "A", column: "LITH", method: "grav", background: "2.67", units: { Andesite: "2.7", Basalt: "2.95", Air: "air" } });
  assert.equal(typedColumn(list, a), "LITH"); assert.equal(typedColumn(list, b), "");
  assert.equal(typedValues(list, b, "LITH", "grav"), null, "nothing by itself");
  assert.deepEqual(typedElsewhere(list, b, "ROCK", "grav", ["Andesite", "Air", "Dyke"]), { n: 1, model: "A", units: { Andesite: "2.7" }, background: "2.67" }, "air is not handed on");
  assert.equal(typedElsewhere(list, b, "ROCK", "grav", ["Andesite"], { Andesite: "2.7" }), null, "nothing to change");
  assert.equal(typedElsewhere(list, a, "LITH", "grav", ["Andesite"]), null, "its own are no other model's");
  for (let i = 0; i < 60; i++) list = withTyped(list, { id: `m${i}`, name: `M${i}` }, "L", "grav", { units: { q: "1" } });
  assert.equal(list.length, 40);
});

test("#5516 saved and reopened, and moved to another coordinate system: the same answer", () => {
  const rows = grid(6, (i, j, k, t) => ({ AU: k < 2 ? "" : 0.1 + t * 0.013, LITH: rock(i, j, k) })), m = csv(rows), v = unitModel(m, "LITH"), before = modelBody(v, props(v), 2.7).cells;
  const [back] = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([m])))), w = unitModel(back, "LITH");
  assert.deepEqual(sorted(modelBody(w, props(w), 2.7).cells), sorted(before));
  const { fields } = reprojectProject({ project: { crs: "EPSG:26909" }, collars: [], survey: [], layers: {}, voxelModels: [m] }, 26909, 26910), moved = unitModel(fields.voxelModels[0], "LITH"), after = modelBody(moved, props(moved), 2.7).cells;
  assert.equal(after.length, before.length);
  after.forEach((c, i) => { const { x, y } = reprojectXY(before[i][0], before[i][1], 26909, 26910); assert.ok(Math.hypot(c[0] - x, c[1] - y) < 0.01 && c[6] === before[i][6], `block ${i}`); });
});
