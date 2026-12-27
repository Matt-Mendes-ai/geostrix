// TASKS.csv #5863 — a 3D DC / IP model shown In colour: its unmeasured ground looks like the measured, so every legend says it is included: the 3D view's,
// a section's and a level plan's where they cut such a block, their exported pictures, and Layout's
import test from "node:test";
import assert from "node:assert/strict";
import { allocateLegendRows, legendGroupsToItems, voxelLegendGroups } from "../src/lib/legendGroups.js";
import { groupSectionLegend, sectionModelLegend } from "../src/lib/sectionLegend.js";
import { levelPlanFurniture, sectionKeyFurniture } from "../src/lib/figureFurniture.js";
import { makeSectionPayload } from "../src/modules/viewer/sectionPayload.js";
import { planBuildNow } from "../src/modules/viewer/levelPlanBuild.js";
import { colorForVoxelValue } from "../src/lib/layers.js";
import { voxelCellShown } from "../src/lib/viewer/geomath.js";

const SAYS = "Includes unmeasured ground (extrapolated).";
// measured blocks at N 50, an unmeasured one at N 150; and one measured under it
const at = (y, z, value, o = {}) => ({ x: 100, y, z, dx: 10, dy: 10, dz: 10, value, ...o });
const model = { id: "v", name: "Resistivity (ohm·m) — 3D", method: "dc-3d", unmeasured: "colour", cells: [at(50, 10, 100), at(50, 0, 200), at(150, 10, 400, { unmeasured: true }), at(150, 0, 300)], min: 100, max: 300, colorMode: "continuous", stops: [{ value: 100, color: "#ff0000" }, { value: 300, color: "#0000ff" }] };
const classes = { ...model, colorMode: "discrete" };
const says = (rows) => rows.filter((r) => String(r[0]).endsWith(SAYS)).length;

test("the 3D view's legend and Layout's: once, for a ramp and for classes, only In colour and only where such a block is drawn", () => {
  for (const m of [model, classes]) {
    assert.equal(says(legendGroupsToItems(voxelLegendGroups([m]))), 1);
    for (const other of [{ unmeasured: "grey" }, { unmeasured: "hide" }, { rangeMax: 350 }, { cells: m.cells.filter((c) => !c.unmeasured) }]) assert.equal(says(legendGroupsToItems(voxelLegendGroups([{ ...m, ...other }]))), 0, JSON.stringify(other).slice(0, 40));
  }
  assert.deepEqual(allocateLegendRows(voxelLegendGroups([classes]), 10).rows.map((r) => r.note), [SAYS, undefined]); // over its first class
});

test("a section says it where it cuts such a block, in the window, the export and the snapshot", () => {
  const c = {
    tracesRef: { current: [] }, layers: {}, layerVisible: {}, customLayers: [], customVisible: {}, assays: [], assayElements: [], assayDisplayElements: [], plannedHoles: [], placedSurfaceSamples: [],
    implicitSurfaces: [], implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } }, structurePicksWithHoleAttitude: [], project: {}, terrain: null, lastLithBlock: null, geophysSurveys: [], layerStyles: {},
    numericClip: {}, numericSymbology: {}, visibleHoles: new Set(), layerPrimitivesFor: () => ({ intervals: [], points: [] }), effectiveColor: () => "#000", effectiveLabel: (v) => v, isRowVisible: () => true, pierceSurfaces: () => [], lithUnitColor: () => "#000",
  };
  const cut = (m, n) => makeSectionPayload({ ...c, voxelModels: [m] })({ x: 0, y: n }, { x: 200, y: n }, 20).voxelSlices, key = (m, n) => groupSectionLegend(sectionModelLegend([], cut(m, n)));
  for (const m of [model, classes]) {
    assert.equal(says(key(m, 150)), 1);
    assert.equal(says(key(m, 50)), 0); // measured ground only
    assert.equal(sectionKeyFurniture(key(m, 150)).keys[0].items.at(-1).label, SAYS);
  }
  const grey = (n) => key({ ...model, unmeasured: "grey" }, n).filter((r) => r[0] === "Not measured").length;
  assert.deepEqual([grey(150), grey(50)], [1, 0]); // as before
});

test("a level plan says it where it cuts such a block", () => {
  const ctx = { traces: [], visibleHoles: {}, cache: { current: null }, origin: { x: 0, y: 0, z: 0 }, implicitSurfaces: [], plannedHoleTrace: () => null, assayLegend: () => [], projectValues: () => [], effectiveColor: () => "#000", effectiveLabel: (k, v) => v, layerPrimitivesFor: () => ({ intervals: [], points: [] }), isRowVisible: () => true, voxelModels: [model], voxelCellShown, colorForVoxelValue, layers: {}, layerVisible: {}, implicitMeshes: {}, plannedHoles: [] };
  const ground = (m, rl) => planBuildNow({ ...ctx, cache: { current: null }, voxelModels: [m] }, rl, 5).voxelSlices.map((v) => !!v.ground);
  assert.deepEqual([ground(model, 10), ground(model, 0), ground({ ...model, unmeasured: "grey" }, 10)], [[true], [false], [false]]);
  assert.deepEqual(levelPlanFurniture([["a", "#ff0000"], [SAYS, null, { note: true }]]).keys[0].items, [{ label: "a", color: "#ff0000" }, { label: SAYS, shape: "none" }]);
});
