// A bent section carries the CRS of its points: GeoStrix 0.2.36 reprojects a project without knowing of it, so on opening, a line in another CRS
// than the project's is moved to it, or said to be off when one of the two is not known.
import test from "node:test";
import assert from "node:assert/strict";
import { fieldsFromPayload, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { settleBentCrs } from "../src/lib/bentCrs.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectXY } from "../src/lib/reproject.js";

const bent = (epsg) => ({ id: "b1", name: "Road", epsg, corridor: 25, vertices: [{ x: 500000, y: 6000000 }, { x: 500100, y: 6000000 }, { x: 500180, y: 6000060 }], ax: 500000, ay: 6000000, bx: 500180, by: 6000060 });
const load = (section, epsg) => fieldsFromPayload({ version: PROJECT_VERSION, project: { name: "p", epsg }, bentSections: [section] }, "p").bentSections[0];

test("saved in another CRS than the project's: moved to it on opening", async () => {
  const read = load(bent(32610), 32611);
  assert.equal(read.crsCheck, true);
  const [s] = await settleBentCrs([read], 32611);
  const want = reprojectXY(500100, 6000000, 32610, 32611);
  assert.ok(Math.hypot(s.vertices[1].x - want.x, s.vertices[1].y - want.y) < 0.01);
  assert.deepEqual([s.epsg, s.ax, s.crsCheck, s.crsOff], [32611, s.vertices[0].x, undefined, undefined]);
});

test("a CRS that is not known: the points stay and the section is marked; the same CRS asks nothing", async () => {
  const [s] = await settleBentCrs([load(bent(999999), 32611)], 32611);
  assert.equal(s.crsOff, true);
  assert.equal(s.epsg, 999999);
  assert.deepEqual(s.vertices, bent().vertices);
  const same = load(bent(32610), 32610);
  assert.equal(same.crsCheck, undefined);
  const list = [same];
  assert.equal(await settleBentCrs(list, 32610), list, "nothing to do: the same list, so no edit");
});

test("the CRS named anew while open leaves the points (the data did not move) and is recorded; Reproject all data records its own", async () => {
  const [s] = await settleBentCrs([bent(32610)], 32611);
  assert.deepEqual([s.epsg, s.vertices[0].x], [32611, 500000]);
  const { fields } = reprojectProject({ project: { epsg: 32610 }, bentSections: [bent(32610)] }, 32610, 32611, {});
  assert.equal(fields.bentSections[0].epsg, 32611);
});
