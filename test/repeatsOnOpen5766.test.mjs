// TASKS.csv #5766 — a project saved before v0.2.40 can hold a block model that lists a block twice: the rows that say the same are taken out once when it opens, after its shells are
// settled (their figures were counted with the repeats). Made-up data. By hand: 4 x 4 x 2 blocks of 10 m, 2 g/t -> 32 blocks, 32,000 m3
import test from "node:test";
import assert from "node:assert/strict";
import { fieldsFromPayload, payloadFromFields, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { repeatedBlocks } from "../src/lib/repeatedBlocks.js";
import { shellAsMade } from "../src/lib/shellVolume.js";

const X = 500000, Y = 5000000;
const blocks = () => Array.from({ length: 32 }, (_, n) => ({ x: X + 5 + 10 * (n % 4), y: Y + 5 + 10 * (Math.floor(n / 4) % 4), z: 985 + 10 * Math.floor(n / 16), dx: 10, dy: 10, dz: 10, value: 2 }));
const model = (id, cells) => ({ id, name: `Model ${id}`, source: "import", property: "Au", cells });
const twice = () => { const c = blocks(); return [...c, ...c.map((b) => ({ ...b }))]; };
const shell = (more) => ({ id: "s", name: "Old shell", vertices: [0, 0, 0], indices: [], params: { tool: "shell of a block model at a value range (marching cubes)", modelId: "a", model: "Model a", property: "Au", rangeLow: 1, rangeHigh: null, cellsInRange: 64, cellVolumeM3: 64000, volumeM3: 30000, ...more } });
const file = (voxelModels, more = {}) => JSON.parse(JSON.stringify({ version: PROJECT_VERSION, project: { name: "p", epsg: 26909 }, voxelModels, ...more }));
const open = (f) => { const said = []; const v = fieldsFromPayload(f, "p", said); return { ...v, said }; };

test("rows that say the same are one block after opening, and each model is said once", () => {
  const r = open(file([model("a", twice()), model("b", blocks())]));
  assert.deepEqual(r.voxelModels.map((m) => m.cells.length), [32, 32]);
  assert.deepEqual(r.said.repeated, [{ name: "Model a", n: 32 }]);
  assert.deepEqual([...r.said], [], "nothing was left out for its form: the file keeps its place for Save");
});

test("a model without repeats keeps its very list of blocks and nothing is said", () => {
  const f = file([model("b", blocks())]), r = open(f);
  assert.equal(r.voxelModels[0].cells, f.voxelModels[0].cells);
  assert.equal(r.said.repeated, undefined);
});

test("saved and opened again: no second message", () => {
  const r = open(file([model("a", twice())]));
  const again = open(JSON.parse(JSON.stringify(payloadFromFields(r))));
  assert.equal(again.voxelModels[0].cells.length, 32);
  assert.equal(again.said.repeated, undefined);
});

test("rows that differ stay as they are: that is for the person to settle; the ones that agree still go", () => {
  const c = blocks(), r = open(file([model("a", [...c, { ...c[21], value: 6 }, { ...c[3] }])]));
  assert.equal(r.voxelModels[0].cells.length, 33);
  assert.equal(repeatedBlocks(r.voxelModels[0].cells).differ, 1);
  assert.deepEqual(r.said.repeated, [{ name: "Model a", n: 1 }]);
});

test("an old shell of it holds its blocks once, and is still the shell of that model", () => {
  const r = open(file([model("a", twice())], { generatedSurfaces: [shell({})] })), p = r.generatedSurfaces[0].params;
  assert.deepEqual([p.cellsInRange, p.volumeM3, p.cellVolumeM3], [32, 32000, 32000]);
  assert.ok(shellAsMade(r.generatedSurfaces[0], r.voxelModels));
});

test("so is one with only its largest body, or sculpted since: its own volume stays, the count of its blocks follows", () => {
  for (const more of [{ largestBodyOnly: true }, { manuallyEdited: true }]) {
    const before = shell(more), r = open(file([model("a", twice())], { generatedSurfaces: [before] })), p = r.generatedSurfaces[0].params;
    assert.equal(p.volumeM3, 30000);
    assert.deepEqual([p.cellsInRange, p.cellVolumeM3], [32, 32000]);
    assert.ok(shellAsMade(r.generatedSurfaces[0], r.voxelModels), JSON.stringify(more));
  }
});

test("a shell of a model that changed since keeps its record", () => {
  const r = open(file([model("a", twice())], { generatedSurfaces: [shell({ cellsInRange: 50, cellVolumeM3: 50000, largestBodyOnly: true })] })), p = r.generatedSurfaces[0].params;
  assert.deepEqual([p.cellsInRange, p.cellVolumeM3], [50, 50000]);
  assert.ok(!shellAsMade(r.generatedSurfaces[0], r.voxelModels));
});

test("blocks in the order of a grid are passed over without a table, whichever way it runs, and a repeat in any order is found", () => {
  const list = (order, sign) => { const o = []; for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) for (let c = 0; c < 4; c++) { const p = {}; order.forEach((k, i) => { p[k] = 100 + sign[i] * 10 * [a, b, c][i]; }); o.push({ ...p, dx: 10, dy: 10, dz: 10, value: 1 }); } return o; };
  for (const order of [["x", "y", "z"], ["x", "z", "y"], ["y", "x", "z"], ["y", "z", "x"], ["z", "x", "y"], ["z", "y", "x"]]) for (const sign of [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, -1]]) {
    const c = list(order, sign);
    assert.equal(repeatedBlocks(c), null, order.join("") + sign);
    for (const at of [0, 1, 7, 60, 120]) { const d = [...c.slice(0, at), { ...c[at % 119] }, ...c.slice(at)]; assert.equal(repeatedBlocks(d)?.same, 1, `${order.join("")} ${sign} at ${at}`); }
    assert.equal(repeatedBlocks([...c, { ...c[8], value: 9 }]).differ, 1);
  }
});
