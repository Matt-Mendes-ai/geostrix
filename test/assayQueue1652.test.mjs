// TASKS.csv #1652 — every assay-like file of a drop goes through the Geochem import in turn, pXRF by its name.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("the 3D View hands over every file; Geochem queues them and routes pXRF by name", () => {
  assert.match(fs.readFileSync("src/modules/viewer/importPipelineImpl.js", "utf8"), /requestModuleAction\("import-assay-file", \{ files(, returnTo: [^}]*)? \}\);/);
  const g = fs.readFileSync("src/modules/GeochemModule.jsx", "utf8");
  assert.match(g, /const fs = p\?\.files \|\| \(p\?\.file \? \[p\.file\] : \[\]\); (returnToRef\.current = p\?\.returnTo \|\| null; )?(dropUnitsRef\.current = p\?\.depthUnits \|\| null; )?enqueueAssayFiles\(fs\);/);
  assert.match(g, /\(asSamplesRef\.current\.has\(f\) \? handleSurfaceFile\(f\) : handleFile\(f, \/pxrf\|xrf\/i\.test\(f\.name\)\)\)\.finally\(/);
  assert.match(g, /fs\.forEach\(\(f\) => asSamplesRef\.current\.add\(f\)\); enqueueAssayFiles\(fs\);/, "#6031 — sample files picked together: each in turn");
  // #6031 — the surface samples' window holds the queue as the assay window does: of two sample files dropped together the first was lost
  assert.match(g, /useEffect\(\(\) => \{ assayOpenRef\.current = !!\(assayModal \|\| surfaceModal\); if \(!assayOpenRef\.current\) nextQueuedFile\(\); \}, \[assayModal, surfaceModal\]\);/);
  for (const m of g.matchAll(/\n( *)setSurfaceModal\(\{|\n( *)setSurfaceModal\(prev \?/g)) assert.match(g.slice(m.index - 120, m.index), /assayOpenRef\.current = true;/, "said at once, before React has run the effect");
  assert.match(g, /if \(!back \|\| fileQueueRef\.current\.length\) return false;/, "back to the tab of the drop after its last file");
  assert.match(g, /enqueueAssayFiles\(files\); \/\/ #1652/);
});
