// TASKS.csv #4164 (the remainder of #4156): a table GeoStrix cannot place (the SWIR sheets: Vein guess, From missing, Import disabled) is asked about in words, and the
// final card says assays are not in yet. Source-level wiring (the live drive is in the TASKS.csv row) plus the card's locale key.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("#4164 the dialog asks 'What is this?' when required columns are missing and no pointer fits", () => {
  const m = read("../src/components/ImportMappingModal.jsx");
  assert.match(m, /missingRequired\.length > 0 && modal\.file && !MAP_FILE\.test\(modal\.file\.name \|\| ""\) && !\(missingRequired\.some\(\(f\) => f\.key === "hole_id"\) && \(looksLikeSurfaceStructures\(modal\.headers\) \|\| looksLikeStationTable\(modal\.headers\)\)\)/);
  assert.match(m, /data-what-is-this/);
  assert.match(m, /requestModuleAction\("import-as-assays", \{ file \}\)/);
  assert.match(m, /target: "custom", customName: [^\n]*mapping: guessMapping\("custom", modal\.headers \|\| \[\]\)/, "the log answer is a custom layer with the columns guessed for it");
  assert.match(m, /\{tr\("Leave it out"\)\}/);
  // no new strings: all three answers and the question are the app's existing words
  for (const k of ["What is this?", "Assays", "Import it as its own layer", "Leave it out"]) assert.ok(JSON.parse(read("../src/locales/es.json"))[k], k);
});

test("#4164 the Assays answer reaches the Geochem hand-over, at the queue's end when a drop is running", () => {
  const p = read("../src/modules/viewer/importPipelineImpl.js");
  assert.match(p, /const importAsAssays = \(file\) => \{ assayHandoffRef\.current\.push\(file\); if \(!importActiveRef\.current\) handOverAssays\(\); \};/);
  assert.match(p, /return \{ commitImport, handleDrop, importAsMapLayer, importAsAssays,/);
  assert.match(read("../src/modules/viewer/useImportPipeline.js"), /useModuleAction\(\["import-as-assays"\], \(_a, p\) => \{ if \(p\?\.file\) run\(\(x\) => x\.importAsAssays\(p\.file\)\); \}\);/);
});

test("#4164 the final card says assays are not in yet, with the way to Geochem", () => {
  const s = read("../src/components/StartDialogs.jsx");
  assert.match(s, /\{!noDrill && \(collars\?\.length \|\| 0\) > 0 && !\(store\.assays\?\.length\) && <div data-start-assays-missing=""/);
  assert.match(s, /\{tr\("Assays: not in yet\."\)\}/);
  for (const l of ["es", "pt", "fr", "ar"]) { const j = JSON.parse(read(`../src/locales/${l}.json`)); assert.ok(j["Assays: not in yet."] && j["Assays: not in yet."] !== "Assays: not in yet.", l); }
});
