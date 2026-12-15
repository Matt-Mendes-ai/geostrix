// TASKS.csv #4874 (Codex audit 25, GS-226) — Nested pits prices the blocks of the shell's Pit area, as the shell did
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runPitShell, runPitSeries } from "../src/lib/pitShell.js";
import { ringWithWaste, clipToRing, savedPitArea } from "../src/lib/pitArea.js";
import { moveDesignsAndPicks } from "../src/lib/reprojectDesign.js";

// the audit's reference cell (2 t of ore, margin 14) and a second like it east of the area
const cell = (x) => ({ x, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 10 });
const model = { cells: [cell(0.5), cell(1.5)] };
const ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
const econ = { unit: "g/t", element: "Au", price: 1, priceUnit: "g", recovery: 100, miningCost: 1, processingCost: 2, density: 2, slopeDeg: 45 };
const strings = [{ id: "a1", name: "North", closed: true, vertices: ring.map((p) => [...p, 0]) }];

test("the shell and the series at factor 1 price the same one cell", () => {
  const cells = ringWithWaste(model, ring, 45).cells;
  const one = runPitShell({ ...econ, cells });
  assert.equal(one.oreT, 2);
  assert.equal(one.money, 14);
  const series = runPitSeries({ ...econ, cells }, [1]);
  assert.equal(series.runs[0].oreT, 2);
  assert.equal(series.runs[0].moneyBase, 14);
  assert.equal(clipToRing(model, ring).cells.length, 1); // the by-product, other grades and penalty lines
  assert.equal(clipToRing(model, null), model);
});

test("the saved area: its outline, else the string of its name with its block count, else unresolved", () => {
  assert.equal(savedPitArea({ inputs: {} }, strings, model), null);
  assert.deepEqual(savedPitArea({ inputs: { areaRing: ring }, pitArea: "North" }, [], model), { name: "North", ring });
  assert.deepEqual(savedPitArea({ inputs: {}, pitArea: "North", blocksInArea: 1 }, strings, model), { name: "North", ring });
  assert.deepEqual(savedPitArea({ inputs: {}, pitArea: "North", blocksInArea: 1 }, [], model), { name: "North", missing: true });
  assert.deepEqual(savedPitArea({ inputs: {}, pitArea: "North", blocksInArea: 2 }, strings, model), { name: "North", missing: true });
});

test("a change of the project's CRS moves the saved outline with the design strings", () => {
  const surfaces = [{ id: "p", params: { inputs: { areaRing: ring } } }, { id: "q", params: { inputs: {} } }];
  const { fields } = moveDesignsAndPicks({}, { generatedSurfaces: surfaces }, (x, y) => [x + 100, y]);
  assert.deepEqual(fields.generatedSurfaces[0].params.inputs.areaRing[0], [100, 0]);
  assert.equal(fields.generatedSurfaces[1], surfaces[1]);
});

test("the panes save the outline and Nested pits applies it to every model", () => {
  const pane = fs.readFileSync("src/components/PitShellPane.jsx", "utf8"), nested = fs.readFileSync("src/components/NestedPitsPane.jsx", "utf8");
  assert.match(pane, /areaId: area\.id, areaRing: ringOf\(area\)/);
  assert.match(nested, /modelWithCodeDensity\(ringWithWaste\(model, ring, inputs\.slopeDeg\)/);
  assert.match(nested, /byModel: clipToRing\(byModel, ring\)/);
  assert.match(nested, /alsoModels: alsoPairs\.map\(\(\{ m \}\) => clipToRing\(m, ring\)\)/);
  assert.match(nested, /disabled: !factors\.length \|\| byMissing \|\| areaMissing \|\| lost/);
});
