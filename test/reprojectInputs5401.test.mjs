// TASKS.csv #5401 — Change project CRS left coordinates behind: a surface's saved solve points and orientations (a model run takes a Faults-pane
// fault from them), the origin of its solve box, its recorded bearings, and the drill programs' pads and holes. And a project an earlier version
// moved still holds the old points: those are told, and no run reads them. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { pointTransform, turnGridBearing } from "../src/lib/reproject.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { buildFaultPlanes } from "../src/modules/viewer/faultRun.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const FROM = 32610, TO = 32611, T = pointTransform(FROM, TO);
const project = { epsg: FROM, crsSet: true };
const E = 500000, N = 6100000;

// a fault built as the Faults pane builds it: six points on a plane dipping 60° to the east
function fault() {
  setUnitsProject(project);
  const points = [];
  for (const [along, down] of [[0, 0], [200, 0], [400, 0], [0, 150], [200, 150], [400, 150]]) points.push({ x: E + down * 0.5, y: N + along, z: 300 - down * Math.sqrt(3) / 2 });
  let made = null;
  buildFaultPlanes({ faults: [{ i: 0, name: "F1", items: [{ kind: "map", name: "trace", points }], spec: { ok: true, points, orientations: [], said: [] } }], extent: "box", marginM: 0, gapM: 25,
    addSurface: (m) => { made = m; return "s1"; } });
  assert.ok(made?.params?.inputs?.points?.length >= 6, "the pane kept its inputs");
  return { id: "s1", name: made.name, type: "fault", vertices: Array.from(made.positions), indices: Array.from(made.indices), params: made.params };
}
const offBy = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

test("a fault's saved points and orientations move with its surface", () => {
  const s = fault(), r = reprojectProject({ project, generatedSurfaces: [s] }, FROM, TO);
  const moved = r.fields.generatedSurfaces[0], was = s.params.inputs, is = moved.params.inputs;
  is.points.forEach((p, i) => { assert.ok(offBy(p, T(was.points[i][0], was.points[i][1])) < 0.02, `point ${i} off by ${offBy(p, T(was.points[i][0], was.points[i][1]))} m`); assert.equal(p[2], was.points[i][2]); });
  is.orientations.forEach((o, i) => {
    const w = was.orientations[i];
    assert.ok(offBy(o, T(w[0], w[1])) < 0.02, "orientation place");
    assert.equal(o[3], w[3], "dip");
    assert.ok(Math.abs(o[4] - turnGridBearing(T, w[0], w[1], w[4])) < 0.05, `dip direction ${o[4]} from ${w[4]}`);
    assert.ok(Math.abs(o[4] - w[4]) > 2, "the grid turns a few degrees between these zones");
  });
  // what a layer-cake run reads is where the surface is
  const xs = moved.vertices.filter((_, i) => i % 3 === 0), ys = moved.vertices.filter((_, i) => i % 3 === 1);
  for (const [x, y] of is.points) assert.ok(x > Math.min(...xs) - 50 && x < Math.max(...xs) + 50 && y > Math.min(...ys) - 50 && y < Math.max(...ys) + 50, "inside the sheet");
  assert.ok(Math.abs(moved.params.faultEvidence.dipDir - turnGridBearing(T, E, N, s.params.faultEvidence.dipDir)) < 1, "the recorded dip direction turns too");
});

test("the solve box keeps its place: its origin moves and its extent stays offsets from it", () => {
  const origin = [E + 200, N + 200, 100], extent = [-300, 300, -250, 250, -200, 250];
  const s = { id: "g", name: "Contact", vertices: [E, N, 100, E + 100, N, 100, E, N + 100, 100], indices: [0, 1, 2], params: { extent, extentOrigin: origin, dipDir: 90, searchEllipsoid: { azimuth: 45, dip: 0 } } };
  const p = reprojectProject({ project, generatedSurfaces: [s] }, FROM, TO).fields.generatedSurfaces[0].params;
  const c = T(origin[0], origin[1]);
  assert.ok(offBy(p.extentOrigin, c) < 0.01, `origin off by ${offBy(p.extentOrigin, c)} m`);
  assert.equal(p.extentOrigin[2], 100);
  // the same box on the ground: its centre where the old centre went, its sides about as long (the grid turns it a few degrees)
  assert.ok(Math.abs((p.extent[0] + p.extent[1]) / 2) < 2 && Math.abs((p.extent[2] + p.extent[3]) / 2) < 2, p.extent.join());
  assert.ok(p.extent[1] - p.extent[0] > 590 && p.extent[1] - p.extent[0] < 660, p.extent.join());
  assert.deepEqual(p.extent.slice(4), [-200, 250]);
  assert.ok(Math.abs(p.dipDir - turnGridBearing(T, E, N, 90)) < 1);
  assert.ok(Math.abs(p.searchEllipsoid.azimuth - turnGridBearing(T, E, N, 45)) < 1);
});

test("a saved drill program's pads and holes move", () => {
  const drillPrograms = [{ id: "p", inputs: { pads: [{ x: E, y: N, z: 300 }, { x: E + 50, y: N, z: 300, isNew: true }], newPads: [{ x: E + 50, y: N, z: 300, zSource: "terrain" }] },
    versions: [{ n: 1, holes: [{ plannedId: "h", x: E, y: N, azimuth: 90, dip: -60, length: 100 }] }] }];
  const d = reprojectProject({ project: { ...project, drillPrograms } }, FROM, TO).fields.project.drillPrograms[0];
  assert.ok(offBy([d.inputs.pads[0].x, d.inputs.pads[0].y], T(E, N)) < 0.01);
  assert.equal(d.inputs.newPads[0].zSource, "terrain");
  assert.ok(offBy([d.inputs.newPads[0].x, d.inputs.newPads[0].y], [d.inputs.pads[1].x, d.inputs.pads[1].y]) < 1e-6, "a new pad still matches its saved pad");
  const h = d.versions[0].holes[0];
  assert.ok(offBy([h.x, h.y], T(E, N)) < 0.01 && Math.abs(h.azimuth - turnGridBearing(T, E, N, 90)) < 0.05 && h.plannedId === "h");
});

test("points an earlier version left behind are told, and no model run or export reads them", async () => {
  const { inputsElsewhere } = await import("../src/lib/oldInputs.js");
  const s = fault();
  assert.equal(inputsElsewhere(s), false, "as built");
  const moved = reprojectProject({ project, generatedSurfaces: [s] }, FROM, TO).fields.generatedSurfaces[0];
  assert.equal(inputsElsewhere(moved), false, "as moved now");
  assert.equal(inputsElsewhere({ ...moved, params: { ...moved.params, inputs: s.params.inputs } }), true, "as an earlier version moved it");
  assert.equal(inputsElsewhere({ vertices: moved.vertices, params: { inputs: { wasteDensity: 2.7 } } }), false, "no points");
  assert.equal(inputsElsewhere({ params: { inputs: { ...s.params.inputs } } }), false, "no mesh, never asked with one");
  const run = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(run, /if \(inputsElsewhere\(s\)\) return \{ why: oldInputsLine\(\) \};/);
});

// Seen in the app: the 3D view keeps its surfaces without their mesh (ViewerModule strips vertices and indices), so the note never showed there.
test("#5401 the view's record, without the mesh, says the same as the saved one once that was asked at load", async () => {
  const { inputsElsewhere } = await import("../src/lib/oldInputs.js");
  const saved = { vertices: [500000, 6100000, 1, 500100, 6100000, 1, 500000, 6100100, 1], params: { inputs: { points: [[6000000, 2100000, 300, 0], [6000100, 2100100, 300, 0]] } } };
  const { vertices: _v, ...meta } = saved;
  assert.equal(inputsElsewhere(saved), true);
  assert.equal(inputsElsewhere(meta), true);
  assert.equal(inputsElsewhere({ params: { inputs: { points: [[1, 2, 3]] } } }), false, "never asked with a mesh: nothing is said");
  const view = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(view, /inputsElsewhere\(s\);[^\n]*\n\s+const \{ vertices: _v, indices: _i, \.\.\.meta \} = s;/);
});

test("#5401 'Model inputs' on a left-behind surface gives the old-CRS line, not 'made before GeoStrix kept inputs'", () => {
  const src = readFileSync(new URL("../src/modules/viewer/exportSurface.js", import.meta.url), "utf8");
  assert.match(src, /if \(!run\.length\) \{[^\n]*inputsElsewhere\(surf\) \? "Saved points are in an old CRS: build it again\." : "This surface was made before/);
});
