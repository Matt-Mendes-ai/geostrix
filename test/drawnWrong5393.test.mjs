// TASKS.csv #5393 — moving a project out of feet marks what was built from its hole paths there, and nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { markDrawnWrong } from "../src/lib/drawnWrong.js";
import { reprojectProject } from "../src/lib/projectReproject.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8"))); // 2227 is in feet only once the table is read

const S = (id, type, tool, params = {}) => ({ id, name: id, type, params: { tool, ...params } });
const surfaces = [
  S("contact", "other", "implicit surface (GemPy)"), S("imported", "imported", "imported solid"), S("dip", "other", "surface map dip projection"),
  S("clipImported", "other", "surface clipped to a boundary", { from: "imported" }), S("clipContact", "other", "surface clipped to a boundary", { from: "contact" }),
  S("pitInversion", "pit_shell", "conceptual pit shell", { model: "inversion" }), S("pitEstimate", "pit_shell", "conceptual pit shell", { model: "estimate" }),
  S("faultMap", "fault", "Faults pane: sheeted planes", { faultEvidence: { kinds: { map: 2 } } }), S("faultPicks", "fault", "Faults pane: sheeted planes", { faultEvidence: { kinds: { pick: 3 } } }),
];
const models = [{ id: "estimate", name: "estimate", source: "estimate-idw" }, { id: "inversion", name: "inversion", source: "simpeg" }, { id: "calc", name: "calc", source: "calc", params: { calc: { inputs: [{ model: "estimate" }] } } }];
const DRILLED = ["contact", "clipContact", "pitEstimate", "faultPicks", "estimate", "calc"];

test("out of feet: what drilling went into is marked and named; imports, map and inversion results are not; nothing is removed", () => {
  const r = markDrawnWrong(2227, { surfaces, models });
  assert.deepEqual(r.names, DRILLED);
  assert.equal(r.generatedSurfaces.length, surfaces.length);
  assert.equal(r.voxelModels.length, models.length);
  assert.deepEqual([...r.generatedSurfaces, ...r.voxelModels].filter((o) => o.params?.holesDrawnWrong).map((o) => o.name), DRILLED);
});

test("out of a CRS in metres nothing is marked", () => {
  assert.deepEqual(markDrawnWrong(32610, { surfaces, models }), { names: [] });
});

test("an older implicit surface records no source, so its mark says may; a run that says holes is sure, one from a map is not marked", () => {
  const list = [S("old", "other", "implicit surface (GemPy)"), S("holes", "other", "implicit surface (GemPy)", { builtFrom: "holes" }), S("map", "other", "stratigraphic stack (GemPy)", { builtFrom: "map" }),
    S("clipOld", "other", "surface clipped to a boundary", { from: "old" })];
  const r = markDrawnWrong(2227, { surfaces: list });
  assert.deepEqual(r.generatedSurfaces.map((s) => s.params.holesDrawnWrong ?? null), ["may", true, null, "may"]);
});

test("a project move out of feet writes the mark and names what to run again; a move between metre CRSs does not", () => {
  const live = { project: { epsg: 2227, crsSet: true }, generatedSurfaces: [{ id: "a", name: "Top of ore", type: "other", vertices: [6000000, 2100000, 10, 6000100, 2100000, 10, 6000000, 2100100, 10], indices: [0, 1, 2], params: { tool: "implicit surface (GemPy)", builtFrom: "holes" } }],
    voxelModels: [{ id: "v", name: "Au estimate", source: "estimate-idw", cells: [{ x: 6000000, y: 2100000, z: 0, v: 1, dx: 100, dy: 100, dz: 10 }] }] };
  const { fields, report } = reprojectProject(live, 2227, 32610);
  assert.equal(fields.generatedSurfaces[0].params.holesDrawnWrong, true);
  assert.equal(fields.voxelModels[0].params.holesDrawnWrong, true);
  assert.ok(fields.voxelModels[0].cells[0].x < 1000000, "moved");
  assert.ok(report.notes.includes("Built while holes were drawn wrong: run them again: Top of ore, Au estimate."), report.notes.join(" | "));
  const again = reprojectProject({ ...live, ...fields }, 32610, 32609);
  assert.equal(again.fields.generatedSurfaces[0].params.holesDrawnWrong, true, "kept until it is built again");
  assert.ok(!again.report.notes.some((n) => n.startsWith("Built while")));
});

test("the moved lists are the ones marked", () => {
  const moved = { generatedSurfaces: surfaces.map((s) => ({ ...s, moved: true })) };
  const r = markDrawnWrong(2227, { surfaces, models: [] }, moved);
  assert.ok(r.generatedSurfaces.every((s) => s.moved));
});
