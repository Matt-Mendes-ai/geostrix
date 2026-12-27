// TASKS.csv #4128 / #4129 (side 3, from the #4107 sweep). Synthetic headers plus the repo's own Mount Raymond sample.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { looksLikeSurfaceStructures } from "../src/lib/mapStructures.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const headersOf = (p) => read(p).split(/\r?\n/)[0].split(",");

test("#4128 a table of outcrop measurements (easting / northing, strike or dip direction, dip) is recognized", () => {
  assert.ok(looksLikeSurfaceStructures(headersOf("../sample_data/mount_raymond/bedding.csv")), "the Mount Raymond bedding table");
  assert.ok(looksLikeSurfaceStructures(headersOf("../sample_data/qc_rouyn_noranda/structures.csv")), "the Rouyn-Noranda structures");
  assert.ok(looksLikeSurfaceStructures(["X", "Y", "Strike", "Dip"]));
  assert.ok(looksLikeSurfaceStructures(["easting", "northing", "dip", "dip_direction"]), "a dip direction in place of a strike");
});

test("#4128 what is not outcrop measurements is not offered the button", () => {
  assert.ok(!looksLikeSurfaceStructures(["hole_id", "depth", "dip", "dip_direction"]), "a downhole structure log has no easting / northing");
  assert.ok(!looksLikeSurfaceStructures(["x", "y", "value"]), "a point survey: no dip");
  assert.ok(!looksLikeSurfaceStructures(["easting", "northing", "dip"]), "a dip alone says nothing of the plane's direction");
  assert.ok(!looksLikeSurfaceStructures(["easting", "northing", "au_ppm"]));
  assert.ok(!looksLikeSurfaceStructures([]) && !looksLikeSurfaceStructures(undefined));
});

test("#4128 the dialog offers it before the station-table pointer, only when no hole column is mapped, and hands the file over", () => {
  const modal = read("../src/components/ImportMappingModal.jsx");
  assert.match(modal, /missingRequired\.some\(\(f\) => f\.key === "hole_id"\) && modal\.file && !MAP_FILE\.test\(modal\.file\.name \|\| ""\) && looksLikeSurfaceStructures\(modal\.headers\)/);
  assert.match(modal, /goToModule\("surface"\); handStructureFiles\(\[file\]\);/);
  assert.match(modal, /!looksLikeSurfaceStructures\(modal\.headers\) && !sampleTable && looksLikeStationTable\(modal\.headers\)/, "the two pointers never show together");
  // not a module action: the first listener (the StrixViewer instance, same panel mounted) would consume it before the lazily mounted Geological Mapping one (found live)
  assert.match(read("../src/components/SurfaceMappingPanel.jsx"), /useEffect\(\(\) => \{ if \(handedFiles\?\.length\) \{ readStructCsv\(handedFiles\); onHandedTaken\?\.\(\); \} \}, \[handedFiles\]\);/);
  assert.match(read("../src/modules/ViewerModule.jsx"), /if \(mode !== "surface"\) return undefined; const run = \(\) => \{ const f = takeHandedStructureFiles\(\); if \(f\) \{ setHandedStructs\(f\); setToolPane\("sgStructs"\); [^\n]*setInterpretOpen\(false\); [^\n]*\} \}; run\(\); return onStructureHandoff\(run\);/);
});

test("#4128 both new strings are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const j = JSON.parse(read(`../src/locales/${l}.json`));
    for (const k of ["No hole column: these read as outcrop structures.", "Add to Outcrop structures"]) assert.ok(j[k] && j[k] !== k, `${l}: ${k}`);
  }
});

test("#4129 Finish waits for the unit's name (and says why); Identify and drawing never run together", () => {
  const pane = read("../src/components/UnitPolygonPane.jsx");
  assert.match(pane, /disabled=\{n < 3 \|\| !unit\.trim\(\)/);
  assert.match(pane, /\{n >= 3 && !unit\.trim\(\) && <div[^>]*>\{nameUnitText\}<\/div>\}/);
  assert.equal(pane.split('tr("Name the unit before finishing the polygon.")').length - 1, 1, "one string, so no new words (the word ceiling, #3899)");
  const vm = read("../src/modules/ViewerModule.jsx");
  assert.match(vm, /identify\.setOn\(true\); if \(interpret\.on\) stopInterpret\(\);/, "turning Identify on ends a line being drawn");
  assert.match(vm, /setPickHoleMode\(false\); if \(identify\.on\) identify\.stop\(\); \/\* #4129 \*\/ setInterpret/, "starting a line / polygon turns Identify off");
});

import { handStructureFiles, takeHandedStructureFiles, onStructureHandoff } from "../src/lib/structureHandoff.js";
test("#4128 the hand-over waits for the instance that takes it, once", () => {
  globalThis.window = new EventTarget(); let heard = 0; const off = onStructureHandoff(() => { heard++; });
  assert.equal(takeHandedStructureFiles(), null);
  handStructureFiles(["a.csv"]);
  assert.equal(heard, 1);
  assert.deepEqual(takeHandedStructureFiles(), ["a.csv"]);
  assert.equal(takeHandedStructureFiles(), null, "taken once");
  handStructureFiles([]); assert.equal(heard, 1, "nothing to hand over: no event");
  off(); delete globalThis.window;
});
