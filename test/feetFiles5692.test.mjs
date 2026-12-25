// TASKS.csv #5692 / #5685 — a project in feet has feet across the ground and metres for elevations; its DXF, OMF and .geoh5 said metres for all.
// And a DXF's own $INSUNITS was dropped on import without a word. SYNTHETIC data.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { buildDXF, dxfNotes, dxfInsUnits, parseDXF } from "../src/lib/dxf.js";
import { stringFeatures } from "../src/lib/designStrings.js";

const FEET = { name: "Feet", crsSet: true, epsg: 2285 }, METRES = { name: "Metres", crsSet: true, epsg: 26910 };
const features = stringFeatures([{ name: "S1", color: "#ff0000", closed: false, vertices: [[1200000, 640000, 100], [1200050, 640000, 110]] }]);
const design = (project) => buildDXF({ comment: dxfNotes(project, "Mine Design strings"), insUnits: dxfInsUnits(project), features, geomType: "line" });
const insUnits = (dxf) => { const l = dxf.split(/\r?\n/), i = l.indexOf("$INSUNITS"); return i < 0 ? null : l[i + 2]; };
const foreign = (code, comment = "") => comment + buildDXF({ features, geomType: "line", insUnits: code });
installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
after(() => setUnitsProject(null));

test("#5692 DXF: a project in feet names feet and metres and claims no single unit; a metric or unset project says metres as before", () => {
  const ft = design(FEET);
  assert.equal(insUnits(ft), null);
  assert.match(ft.split(/\r?\n/)[1], /easting and northing in US survey feet, elevations in metres \| CRS: EPSG:2285/);
  for (const p of [METRES, { crsSet: false }]) { assert.equal(insUnits(design(p)), "6"); assert.match(design(p).split(/\r?\n/)[1], /project grid, metres \|/); }
  assert.deepEqual(parseDXF(ft).polylines, parseDXF(design(METRES)).polylines, "the coordinates are the same numbers");
  for (const f of ["DesignLinesPane", "DesignStringsPane", "PitDesignPane"]) assert.ok(fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").includes("insUnits: dxfInsUnits(project)"), f);
});

test("#5692 OMF: no unit claimed for a project in feet, and the description says both; metres as before", async () => {
  const { writeOMF } = await import("../src/lib/omfWriter.js"), { parseOMF } = await import("../src/lib/omf.js");
  const elements = [{ type: "points", name: "P", vertices: [1200000, 640000, 100], data: [] }];
  const read = async (p) => { setUnitsProject(p); const b = await writeOMF({ name: "x", description: "Made here.", elements }); return { back: await parseOMF(b.buffer), text: new TextDecoder("latin1").decode(b) }; };
  const ft = await read(FEET), m = await read(METRES);
  assert.equal(ft.back.units || "", ""); assert.equal(m.back.units, "m");
  assert.match(ft.text, /Made here\. Easting and northing in US survey feet, elevations in metres\./);
  assert.doesNotMatch(m.text, /Easting and northing in/);
});

test("#5692 GeoH5: a project in feet says feet; metres as before", async () => {
  const { geoh5Units } = await import("../src/lib/geoh5Export.js"), { writeGeoh5 } = await import("../src/lib/geoh5Write.js"), { parseGeoh5 } = await import("../src/lib/geoh5.js");
  for (const [p, want] of [[FEET, "feet"], [METRES, "meter"], [{ crsSet: false }, "meter"]]) {
    const { bytes } = await writeGeoh5([{ kind: "points", name: "P", vertices: Float64Array.from([1200000, 640000, 100]), attributes: [] }], geoh5Units(p));
    assert.equal((await parseGeoh5(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).distanceUnit, want);
  }
});

test("#5685 DXF import: a file in feet is said, against the project's own unit; metres, no unit, and a template's inches or millimetres are not", async () => {
  const { dxfUnitNote } = await import("../src/lib/dxfUnits.js");
  setUnitsProject(METRES);
  for (const code of [2, 21]) assert.match(dxfUnitNote(foreign(code)), /the file is in (US survey )?ft, the project in m\. Elevations in (US survey )?ft taken as metres\./i, `$INSUNITS ${code}`);
  for (const code of [6, 0, null, 1, 4]) assert.equal(dxfUnitNote(foreign(code)), "", `$INSUNITS ${code}`);
  setUnitsProject(FEET);
  assert.equal(dxfUnitNote(foreign(2)), "Elevations in ft taken as metres.");
  assert.match(dxfUnitNote(foreign(6)), /the file is in m, the project in ft\.$/);
  assert.equal(dxfUnitNote(design(FEET)), "", "GeoStrix's own file comes back without a word");
  const old = `999\nGeoStrix Mine Design strings | coordinates: project grid, metres | CRS: EPSG:2285 | 2026-12-01\n`;
  assert.equal(dxfUnitNote(foreign(6, old)), "", "a file of an older version, which named metres in a project in feet");
});

test("#5685 DXF import: every place that opens a DXF says it, a solid too", async () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  for (const [f, n] of [["components/DesignStringsPane.jsx", 1], ["components/ExplicitSurfacePanel.jsx", 1], ["modules/GeophysicsModule.jsx", 3], ["modules/viewer/importPipelineImpl.js", 1]]) {
    assert.equal((src(f).match(/dxfUnitNote\(/g) || []).length, n, f); assert.equal((src(f).match(/readDXF\(/g) || []).length, n, `${f}: a new place that opens a DXF`);
  }
  const { parseSolidFile, parseSolidFileStream } = await import("../src/lib/solidImport.js");
  const face = (code) => ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(code), "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", "0", "3DFACE", "8", "A", ...[[0, 0, 5], [10, 0, 5], [0, 10, 5], [0, 10, 5]].flatMap((p, k) => p.flatMap((v, a) => [String((a + 1) * 10 + k), String(v)])), "0", "ENDSEC", "0", "EOF", ""].join("\n");
  setUnitsProject(METRES);
  assert.match(parseSolidFile("a.dxf", face(2)).note, /check the position \(the file is in ft, the project in m\), elevations in ft taken as metres/);
  assert.match((await parseSolidFileStream(new File([face(2)], "a.dxf"))).note, /the file is in ft/);
  assert.doesNotMatch(parseSolidFile("a.dxf", face(6)).note, /position|elevations/);
  // the worker has no open project: the page hands it the unit (a GOCAD surface in feet, in a project in feet, was told to check its position)
  setUnitsProject(null);
  const ts = `GOCAD TSurf 1\nHEADER {\nname:S\n}\nGOCAD_ORIGINAL_COORDINATE_SYSTEM\nNAME Default\nAXIS_NAME "X" "Y" "Z"\nAXIS_UNIT "ft" "ft" "m"\nZPOSITIVE Elevation\nEND_ORIGINAL_COORDINATE_SYSTEM\nTFACE\nVRTX 1 0 0 5\nVRTX 2 10 0 5\nVRTX 3 0 10 5\nTRGL 1 2 3\nEND\n`;
  const feet = { to: "ft", k: 1200 / 3937 }, note = async (name, text, unit) => (await parseSolidFileStream(new File([text], name), null, unit)).note;
  assert.doesNotMatch(await note("a.ts", ts, feet), /position/); assert.match(await note("a.ts", ts, { to: "m", k: 1 }), /the file is in ft, the project in m/);
  assert.doesNotMatch(await note("a.dxf", face(2), feet), /position/); assert.match(await note("a.dxf", face(6), feet), /the file is in m, the project in ft/);
  assert.match(src("lib/solidImportClient.js"), /postMessage\(\{ file, unit: /); assert.match(src("lib/solidImport.worker.js"), /e\.data\.unit\)/);
});
