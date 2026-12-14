// TASKS.csv #4689 (Codex audit 09, GS-62) — changing the project CRS moved an explicit surface's mesh but not its picks, so a rebuild used the old grid.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";
import { explicitInputRows } from "../src/lib/explicitBuild.js";
import { supportShadeFactors } from "../src/lib/explicitSupport.js";
import { emptyFields } from "../src/lib/projectFields.js";

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const moved = (x, y) => reprojectXY(x, y, 32610, 32611);

function project() {
  const live = emptyFields();
  live.project = { name: "T", epsg: 32610 };
  live.collars = [{ hole_id: "H1", x: 500000, y: 6100000, z: 320, azimuth: 90, dip: -60 }];
  live.survey = [{ hole_id: "H1", depth: 0, azimuth: 90, dip: -60 }, { hole_id: "H1", depth: 200, azimuth: 90, dip: -60 }];
  const on = pointOnTrace(desurveyHole(live.collars[0], live.survey), 150);
  live.explicitSurfaces = [{ id: "d", name: "Fault", unit: "Fault", surfaceId: "g", builtKey: "3:old",
    picks: [{ id: "free", x: 500000, y: 6100000, z: 320, src: "point" }, { id: "dxf", x: 500040, y: 6100010, z: 300, fromDxf: true },
      { id: "hole", hole_id: "H1", md: 150, ...on, src: "trace" }, { id: "gone", hole_id: "H9", md: 5, x: 500020, y: 6100020, z: 310 }],
    lines: [{ imageId: "dxf", pts: [{ x: 500000, y: 6100100, z: 320 }, { x: 500100, y: 6100100, z: 320 }] }] }];
  live.generatedSurfaces = [{ id: "g", name: "Fault", type: "explicit_surface", vertices: [500000, 6100000, 320, 500040, 6100010, 300, 500000, 6100100, 320], indices: [0, 1, 2],
    params: { supportHull: { origin: [500000, 6100000, 320], e1: [1, 0, 0], e2: [0, 1, 0], uv: [-10, -10, 110, -10, 110, 110, -10, 110] } } }];
  return live;
}

test("#4689 free and imported picks and drawn lines move with the mesh; the export reads them there", () => {
  const { fields: f, report } = reprojectProject(project(), 32610, 32611);
  const rows = explicitInputRows(f.explicitSurfaces, []);
  const row = (id) => rows.find((r) => r.pick_id === id);
  const v = f.generatedSurfaces[0].vertices;
  near(row("free").easting, v[0], 0.006, "free pick on the mesh vertex, x"); near(row("free").northing, v[1], 0.006, "y"); assert.equal(row("free").elevation, 320);
  near(row("dxf").easting, v[3], 0.006, "imported pick"); near(row("dxf").northing, v[4], 0.006, "y");
  near(row("gone").easting, moved(500020, 6100020).x, 0.001, "a pick whose hole is gone moves as a point");
  const line = f.explicitSurfaces[0].lines[0].pts;
  near(line[1].x, moved(500100, 6100100).x, 1e-6, "line vertex"); near(line[1].y, moved(500100, 6100100).y, 1e-6, "y"); assert.equal(line[1].z, 320);
  assert.equal(report.counts["explicit surfaces"], 1);
});

test("#4689 a pick on a hole stays at its measured depth on the moved trace", () => {
  for (const rotateAzimuths of [true, false]) {
    const { fields: f } = reprojectProject(project(), 32610, 32611, { rotateAzimuths });
    const pick = f.explicitSurfaces[0].picks[2];
    const want = pointOnTrace(desurveyHole(f.collars[0], f.survey || project().survey), 150);
    near(pick.x, want.x, 1e-6, "x"); near(pick.y, want.y, 1e-6, "y"); near(pick.z, want.z, 1e-6, "z");
    assert.equal(pick.md, 150); assert.equal(pick.hole_id, "H1"); assert.equal(pick.src, "trace");
  }
});

test("#4689 the shading outline of a saved surface moves and turns with it", () => {
  const live = project();
  const { fields: f } = reprojectProject(live, 32610, 32611);
  const was = supportShadeFactors(live.generatedSurfaces[0].vertices, live.generatedSurfaces[0].params.supportHull);
  const now = supportShadeFactors(f.generatedSurfaces[0].vertices, f.generatedSurfaces[0].params.supportHull);
  assert.deepEqual(Array.from(now), Array.from(was));
  assert.ok(Array.from(was).every((x) => x === 1), "the fixture's vertices are inside its outline");
});
