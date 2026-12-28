// A section along a bent line is kept apart from `sections` (an older GeoStrix would draw the chord between its ends), in the project file,
// Undo and the autosave, and moves with Reproject all data.
import test from "node:test";
import assert from "node:assert/strict";
import { FIELDS, UNDO_KEYS, payloadFromFields, projectParts, fieldsFromPayload, emptyFields, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

const bent = { id: "b1", name: "Road", vertices: [{ x: 500000, y: 6000000 }, { x: 500100, y: 6000000 }, { x: 500180, y: 6000060 }], ax: 500000, ay: 6000000, bx: 500180, by: 6000060, corridor: 25 };
const live = (bentSections) => ({ ...emptyFields(), project: { name: "p", epsg: 32610 }, bentSections });

test("saved, autosaved, read back and undone with the project; nothing is written when there are none", () => {
  assert.ok(UNDO_KEYS.includes("bentSections"));
  const payload = JSON.parse(JSON.stringify(payloadFromFields(live([bent]))));
  assert.deepEqual(payload.bentSections, [bent]);
  assert.deepEqual(payload.sections, []);
  assert.deepEqual(fieldsFromPayload(payload, "p").bentSections, [bent]);
  assert.ok(projectParts(live([bent])).some(([k]) => k === "bentSections"));
  assert.ok(!("bentSections" in JSON.parse(JSON.stringify(payloadFromFields(live([]))))));
  assert.ok(!projectParts(live([])).some(([k]) => k === "bentSections"));
  assert.deepEqual(fieldsFromPayload({ version: PROJECT_VERSION }, "p").bentSections, []);
  // the format number stays: GeoStrix 0.2.36 carries a field it does not know through a save (#5327); a new number would make it drop it
  assert.equal(PROJECT_VERSION, 36);
  assert.equal(FIELDS.find((f) => f.key === "bentSections").carried, true);
});

test("Reproject all data moves every vertex, and the ends with them", () => {
  const { fields } = reprojectProject(live([bent]), 32610, 32611, {});
  const [s] = fields.bentSections;
  s.vertices.forEach((v, i) => {
    const { x, y } = reprojectXY(bent.vertices[i].x, bent.vertices[i].y, 32610, 32611);
    assert.ok(Math.hypot(v.x - x, v.y - y) < 0.01, `vertex ${i}: ${v.x}, ${v.y}`);
  });
  assert.deepEqual([s.ax, s.ay, s.bx, s.by], [s.vertices[0].x, s.vertices[0].y, s.vertices[2].x, s.vertices[2].y]);
  assert.equal(s.corridor, 25);
});

// the named exports must reach lazyPart as `default` (a second argument it does not take left React.lazy with nothing and closed the 3D view)
test("the viewer's two bent-line parts are loaded by name", async () => {
  const { readFileSync } = await import("node:fs");
  const v = viewerSource();
  assert.match(v, /import \{ BentSectionList \} from "\.\/BentSections\.jsx";/); // #5945: the layer list, itself loaded on use, takes the list by name
  for (const name of ["BentLineButtons"]) assert.ok(v.includes(`import("./viewer/BentSections.jsx").then((m) => ({ default: m.${name} })))`), name);
});
