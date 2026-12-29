// TASKS.csv #5304 with #5516 — an imported block model's rock units go with it onto a mine grid: the blocks the model does not draw are kept apart (rockUnits.at),
// and must land where a drawn block at the same place does. Made-up model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { mineGridFields } from "../src/lib/mineGridCopy.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { guessBlockModelMapping, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { unitBlocks } from "../src/lib/rockUnits.js";

const X = 648000, Y = 5349000, EPSG = 26917;
const rows = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 2; k++) rows.push({ X: X + i * 20 + 10, Y: Y + j * 20 + 10, Z: 100 + k * 10, AU: i < 2 ? "" : 0.1 + rows.length * 0.01, LITH: i % 2 ? "Basalt" : "Rhyolite" });
const model = () => { const [m] = importBlockModelAttrs(rows, "mine", guessBlockModelMapping(Object.keys(rows[0]), rows).mapping, ["AU"], 1e6); return { id: "v", name: "mine (AU)", source: "csv", cells: m.cells, min: 0, max: 1, rockUnits: m.rockUnits }; };
const moved = async (rotationDeg) => {
  const p = emptyFields(), m = model(); p.voxelModels = [m];
  p.project = { ...p.project, epsg: EPSG, crsSet: true, mineGrid: { name: "G", tie: tieFromOrigin({ lx: 10000, ly: 20000, wx: X, wy: Y, rotationDeg, scale: 1, epsg: EPSG }) } };
  return { from: m, to: (await mineGridFields(p)).fields.voxelModels[0] };
};

test("#5304 a model's rock units on the mine grid: every block, drawn or not, by the same turn, and the model is marked", async () => {
  const { from, to } = await moved(24.3), a = unitBlocks(from, "LITH"), b = unitBlocks(to, "LITH");
  assert.ok(from.cells.length < rows.length, "some blocks are kept apart"); assert.equal(b.cells.length, rows.length);
  assert.equal(to.turnedDeg, 24.3); assert.deepEqual(b.valueLabels, a.valueLabels);
  const at = (c) => [c.x, c.y], d = ([x0, y0], [x1, y1]) => Math.hypot(x1 - x0, y1 - y0);
  for (let i = 0; i < a.cells.length; i++) {
    assert.equal(b.cells[i].value, a.cells[i].value);
    assert.ok(Math.abs(d(at(b.cells[i]), at(b.cells[0])) - d(at(a.cells[i]), at(a.cells[0]))) < 0.01, `block ${i} keeps its distance to the first`);
  }
  assert.ok(b.cells.every((c) => c.x > 9800 && c.x < 10200 && c.y > 19800 && c.y < 20200), "all on the mine grid");
});

test("#5304 a grid with no turn: the units go along and the model is not marked", async () => {
  const { to } = await moved(0);
  assert.ok(!to.turnedDeg); assert.equal(unitBlocks(to, "LITH").cells.length, rows.length);
});
