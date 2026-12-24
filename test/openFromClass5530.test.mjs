// TASKS.csv #5530 — a new estimate is drawn from its second class up, the legend says from what value, the planned-hole checks do not read it as a target; the Grade
// model card says the plane the shell was searched along. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { openFrom, classStops } from "../src/lib/viewer/modelLegendOnAdd.js";
import { isTargetModel } from "../src/lib/targetModel.js";
import { voxelLegendGroups } from "../src/lib/legendGroups.js";
import { voxelCellShown } from "../src/lib/viewer/geomath.js";
import { GUIDED_TOOLS } from "../src/modules/viewer/guided/guidedTools.js";

const cells = Array.from({ length: 1000 }, (_, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: i < 740 ? 0.05 : i < 990 ? 0.5 : 2 }));
const ramp = classStops([{ max: 0.2, color: "#eeeeee" }, { max: 1, color: "#aa8844" }, { max: Infinity, color: "#553311" }], 0.05);
const model = (o = {}) => ({ id: "m", name: "Cu estimate", visible: true, opacity: 1, threshold: 0.05, rangeMax: 2, min: 0.05, max: 2, source: "estimate-idw2", cells, params: { element: "Cu", unit: "%" }, ...ramp, ...o });

test("a new estimate opens from its second class; every block when that would draw nothing, or inside a solid", () => {
  assert.deepEqual(openFrom(cells, ramp), { threshold: 0.2, shownFrom: 0.2 });
  assert.deepEqual(openFrom(cells, ramp, { inSolid: true }), {});
  assert.deepEqual(openFrom(cells.slice(0, 740), ramp), {});
  assert.deepEqual(openFrom(cells.slice(740), ramp), {});
  assert.deepEqual(openFrom(cells, { colorMode: "continuous", stops: ramp.stops }), {});
  assert.equal(cells.filter((c) => voxelCellShown(model(openFrom(cells, ramp)), c)).length, 260);
});

test("the legend says from what value, and its lowest class is gone", () => {
  const g = voxelLegendGroups([model(openFrom(cells, ramp))])[0], whole = voxelLegendGroups([model()])[0];
  assert.match(g.label, / ≥ 0\.2$/); assert.doesNotMatch(whole.label, /≥/);
  assert.equal(g.items.length, whole.items.length - 1);
  assert.doesNotMatch(voxelLegendGroups([model({ shownFrom: 0.2, threshold: 0.05 })])[0].label, /≥/); // Reset
});

test("as it opened it is no target range; a range the user sets is", () => {
  const m = model(openFrom(cells, ramp));
  assert.equal(isTargetModel(m), false);
  assert.equal(isTargetModel({ ...m, threshold: 0.4 }), true);
  assert.equal(isTargetModel({ ...m, rangeMax: 1 }), true);
  assert.equal(isTargetModel(model({ threshold: 0.2 })), true); // a model saved before
});

test("the Grade model card says the plane it was searched along", () => {
  const grade = GUIDED_TOOLS.find((t) => t.id === "grade"), say = (params) => grade.result([{ id: "s", name: "Shell", params }], {}, {}).join(" | ");
  const with1 = say({ searchPlanes: [null, { dip: 35.2, dipAzimuth: 89.7, composites: 40 }, { dip: 12, dipAzimuth: 140, composites: 90 }] });
  assert.match(with1, /Searched along the plane of the grades: 12° towards 140°; 35° towards 090°\./); assert.doesNotMatch(with1, /No trend/);
  assert.match(say({}), /No trend is set: the shell grows evenly in every direction\./);
  assert.doesNotMatch(say({ anisotropy: { dip: 10 } }), /No trend|Searched along/);
});
