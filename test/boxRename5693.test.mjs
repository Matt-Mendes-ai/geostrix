// TASKS.csv #5693 — what was dragged on a section (a Report result box 'box:<hole>|<from>', a hole's name '<hole>|collar' or '|end') keeps its
// place when the hole is renamed: the keys follow the new name, on straight and bent lines, and one Undo puts both back.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, reset } from "./helpers/saveHarness.mjs";
import { renameInSections } from "../src/lib/holeEdit.js";

const offsets = { "box:A|10": [12, -8], "box:A|x|3": [1, 1], "box:AB|10": [2, 2], "A|collar": { dx: 5, dy: 6 }, "A|end": { dx: 7, dy: 8 }, "plan:A|end": { dx: 9, dy: 9 }, titleblock: [3, 4] };
const renamed = { "box:A9|10": [12, -8], "box:A|x|3": [1, 1], "box:AB|10": [2, 2], "A9|collar": { dx: 5, dy: 6 }, "A9|end": { dx: 7, dy: 8 }, "plan:A|end": { dx: 9, dy: 9 }, titleblock: [3, 4] };

test("the dragged places of a renamed hole follow its new name, and no other's", () => {
  const sections = [{ id: "s", name: "Line", labels: { look: "report", offsets } }, { id: "t", name: "Other" }];
  const out = renameInSections(sections, "A", "A9");
  assert.deepEqual(out[0].labels, { look: "report", offsets: renamed });
  assert.equal(out[1], sections[1]);
  assert.equal(renameInSections(sections, "ZZ", "Y"), sections);
});

test("renaming a hole in the project moves them on straight and bent lines; Undo puts them back", { timeout: 60000 }, async (t) => {
  reset();
  const m = await mount();
  t.after(() => m.unmount());
  const collars = ["A", "B"].map((id, i) => ({ hole_id: id, x: 500000 + i * 50, y: 5300000, z: 300, azimuth: 0, dip: 90, length: 100 }));
  const labels = { look: "report", offsets: { "box:A|10": [12, -8] } };
  const content = JSON.stringify({ version: 36, project: { name: "p", epsg: 26917, crsSet: true }, collars, survey: [], layers: {}, customLayers: [],
    sections: [{ id: "s", name: "Line", ax: 500000, ay: 5300000, bx: 500100, by: 5300000, labels }],
    bentSections: [{ id: "b", name: "Bent", epsg: 26917, vertices: [{ x: 500000, y: 5300000 }, { x: 500050, y: 5300000 }, { x: 500100, y: 5300050 }], labels }] });
  const res = await (await m.run(() => m.s.openProject({ ok: true, content, filePath: "C:/p/a.geostrix.json" }), 900));
  assert.equal(res.ok, true, res.error);
  const both = () => [m.s.sections[0].labels.offsets, m.s.bentSections[0].labels.offsets];
  await m.run(() => m.s.renameHole("A", "A9"), 1500);
  assert.deepEqual(both(), [{ "box:A9|10": [12, -8] }, { "box:A9|10": [12, -8] }]);
  await m.run(() => m.s.undo(), 1200);
  assert.deepEqual(both(), [{ "box:A|10": [12, -8] }, { "box:A|10": [12, -8] }]);
});
