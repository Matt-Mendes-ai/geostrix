// TASKS.csv #6004 — the export package without .obs files gives a true reason: a model whose stations were damaged and left out on opening "was made before
// GeoStrix kept its station data", and so was every DC / IP model, for which no run writes .obs files (run: npm test).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { f32ToB64 } from "../src/lib/base64.js";
import { useDictionary } from "../src/lib/i18n.js";

const cells = [0, 1].flatMap((i) => [0, 1].map((j) => ({ x: 500005 + 10 * i, y: 6000005 + 10 * j, z: 95, dx: 10, dy: 10, dz: 10, value: i + j })));
const col = (n) => f32ToB64(Array.from({ length: n }, (_, i) => i + 1));
const stations = () => ({ base: [500000, 6000000], ...Object.fromEntries(["x", "y", "z", "observed", "predicted", "std"].map((k) => [k, col(9)])) });
const model = (more) => ({ id: "m", name: "Gravity", source: "simpeg", method: "grav", cells, ...more });
const REASON = "No .obs files: stations not kept. Run again.";
const run = async (m) => { const r = await buildModelExportZip(m, 26909); assert.ok(!r.error, r.error); return { ...r, text: new TextDecoder().decode((await readZipEntries(r.zip, /provenance/))["provenance.txt"]) }; };

test("#6004 stations damaged and left out on opening: 'not kept', not 'made before GeoStrix kept' them", async () => {
  const whole = await run(model({ stationData: stations() }));
  assert.ok(whole.files.includes("Gravity_observed.obs")); assert.deepEqual(whole.warnings, []);
  const sd = stations(); sd.predicted = sd.predicted.slice(0, -4);
  const opened = withoutBadCounts({ voxelModels: [model({ stationData: sd })] }).voxelModels[0];
  assert.equal(opened.stationData, undefined);
  const r = await run(opened);
  assert.deepEqual(r.warnings, [REASON]); assert.match(r.text, /Note: No \.obs files: stations not kept\. Run again\./); assert.doesNotMatch(r.text, /before GeoStrix/);
});

test("#6004 a model older than the stored stations gets the same line, true for it too", async () => {
  assert.deepEqual((await run(model({}))).warnings, [REASON]);
  assert.deepEqual((await run(model({ method: undefined }))).warnings, [REASON]);
});

test("#6004 a DC / IP model is not told to run again for files no run writes; the provenance says why there are none", async () => {
  for (const method of ["dc", "ip", "dc-3d", "ip-3d", "dc-merged"]) {
    const r = await run(model({ method }));
    assert.deepEqual(r.warnings, [], method); assert.match(r.text, /\.obs files are written for gravity and magnetic models only/, method);
  }
  assert.doesNotMatch((await run(model({}))).text, /magnetic models only/);
});

test("#6004 the line is shown in the interface's language, and the file in the package stays English", async () => {
  for (const code of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(fs.readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), "utf8"));
    assert.ok(d[REASON] && d[REASON] !== REASON, code);
    try { useDictionary(code, d); const r = await run(model({})); assert.deepEqual(r.warnings, [d[REASON]], code); assert.match(r.text, /Note: No \.obs files: stations not kept\. Run again\./, code); } finally { useDictionary("en", null); }
  }
});
