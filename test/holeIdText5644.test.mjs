// TASKS.csv #5644 (Codex workflow review WF02-WF04) — a hole name that is a number in one table and text in another matched nothing, without a word:
// domains, surveys, caps, variogram pairs. GeoStrix's imports make text, so only a file written elsewhere holds numbers: made text as it opens.
import test from "node:test";
import assert from "node:assert/strict";
import { fieldsFromPayload } from "../src/lib/projectFields.js";
import { compactTable } from "../src/lib/compactTable.js";
import { classifyQAQCRow } from "../src/lib/qaqc.js";
import { holeNamesAsText } from "../src/lib/holeNameText.js";
import { mount, fake, reset } from "./helpers/saveHarness.mjs";

const row = (hole_id) => ({ hole_id, from: 0, to: 1, code: "BAS", values: {} });
const foreign = () => ({
  version: 36, project: { name: "Elsewhere" },
  collars: [{ hole_id: 1, x: 0, y: 0, z: 0 }, { hole_id: "001", x: 1, y: 0, z: 0 }],
  survey: [{ hole_id: "1", depth: 0, azimuth: 90, dip: 45 }],
  assays: [row(1), row("001")], surfaceSamples: [{ sample_id: 7, x: 0, y: 0 }],
  layers: { lithology: [row(1)] }, customLayers: [{ id: "c", name: "Core", columns: [], rows: [row(1)] }],
  sections: [{ id: "s", name: "S", holeIds: [1, "001"], lines: [], picks: [{ hole_id: 1, md: 2 }] }],
});

test("numbers become text wherever a hole is named; 1 and 001 stay two holes, other numbers stay numbers", () => {
  const out = fieldsFromPayload(holeNamesAsText(foreign()));
  assert.deepEqual(out.collars.map((c) => c.hole_id), ["1", "001"]);
  assert.deepEqual([out.survey[0].hole_id, out.layers.lithology[0].hole_id, out.customLayers[0].rows[0].hole_id], ["1", "1", "1"]);
  assert.deepEqual(out.assays.map((a) => [a.hole_id, a.from]), [["1", 0], ["001", 0]]);
  assert.deepEqual([out.sections[0].holeIds, out.sections[0].picks[0].hole_id, out.sections[0].picks[0].md], [["1", "001"], "1", 2]);
  assert.equal(out.surfaceSamples[0].sample_id, 7);
});

test("a packed table with numbers, and a project of text names, which is not rebuilt", () => {
  const packed = foreign();
  packed.assays = compactTable(Array.from({ length: 3000 }, (_, i) => row(1 + (i % 3))));
  const out = fieldsFromPayload(holeNamesAsText(packed));
  assert.deepEqual([out.assays.length, out.assays[0].hole_id, out.assays[2].hole_id], [3000, "1", "3"]);
  const text = { ...foreign(), collars: [{ hole_id: "1" }], survey: [], assays: [row("1")], layers: {}, customLayers: [], sections: [] };
  assert.equal(holeNamesAsText(text), text);
});

// lib/qaqc.js reads the name as text: a number threw there, and the report and every QA/QC step stopped
test("QA/QC by name reads the rows of such a file, hole 0 included", () => {
  const out = fieldsFromPayload(holeNamesAsText({ ...foreign(), assays: [row(0), row(7)] }));
  assert.deepEqual(out.assays.map((a) => [a.hole_id, classifyQAQCRow(a, undefined, new Set())]), [["0", "regular"], ["7", "regular"]]);
});

// through the store: the two ways a file from elsewhere gets in
test("an opened file: the names are text in the project", async () => {
  reset();
  const m = await mount();
  try {
    await m.run(async () => { await m.s.openProject({ ok: true, filePath: "C:/p/E.geostrix.json", name: "E.geostrix.json", content: JSON.stringify({ ...foreign(), assays: compactTable(Array.from({ length: 3000 }, (_, i) => row(1 + (i % 2)))) }) }); }, 300);
    assert.deepEqual([m.s.collars.map((c) => c.hole_id), m.s.assays.length, m.s.assays[1].hole_id, m.s.layers.lithology[0].hole_id], [["1", "001"], 3000, "2", "1"]);
  } finally { await m.unmount(); }
});

test("a recovery copy: the names are text in the open project and in another tab's packed tables", async () => {
  reset();
  const other = { ...foreign(), assays: compactTable(Array.from({ length: 3000 }, (_, i) => row(1 + (i % 2)))) };
  fake.autosave = JSON.stringify({ ...foreign(), backgroundTabs: [{ name: "Other", payload: other }] });
  const m = await mount();
  try {
    let found;
    await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    assert.deepEqual(m.s.collars.map((c) => c.hole_id), ["1", "001"]);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Other").id), 300);
    assert.deepEqual([m.s.collars.map((c) => c.hole_id), m.s.assays.length, m.s.assays[1].hole_id], [["1", "001"], 3000, "2"]);
  } finally { await m.unmount(); }
});
