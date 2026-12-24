// TASKS.csv #5682-#5688 (Codex's interchange report) — what a file format did to a value: '0001' read back as 1, a block with no grade written as 0, depths in feet
// read as metres, a missing elevation drawn at 0. Each is taken out and back (or read from a file as another program writes it). SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { parseGeoh5 } from "../src/lib/geoh5.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { writeOMF, volumeElementFromModel } from "../src/lib/omfWriter.js";
import { parseOMF, omfVolumeToCells } from "../src/lib/omf.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";
import { ubcModelText, tensorFromCells } from "../src/lib/modelExport.js";
import { parseDcip2dMesh, parseDcip2dModel, dcip2dSection } from "../src/lib/ubc2d.js";
import { sectionCells } from "../src/lib/dcip.js";
import { parseGocad } from "../src/lib/gocad.js";
import { gocadUnitNotes, unitLine } from "../src/lib/gocadUnits.js";
import { writeVSet, writePLine } from "../src/lib/gocadWrite.js";
import { parseVoxetHeader, voxetGrid } from "../src/lib/gocadVoxet.js";
import { parseSgridHeader, readSgridPoints } from "../src/lib/gocadSgrid.js";
import { parseSolidFile } from "../src/lib/solidImport.js";
import { parseSurpacStr } from "../src/lib/surpacStr.js";
import { surpacStrPoints, surpacDtmSolid } from "../src/lib/surpacDtm.js";
import { parseTableText } from "../src/lib/tabular.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";

installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const ab = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const table = (text) => text.trim().split(/\r\n/).map((l) => l.split(","));
const collar = (id, x) => ({ hole_id: id, x, y: 2000, z: 300, azimuth: 0, dip: -90, length: 30, attrs: { tag_id: id === "DH-23-001" ? "007" : "12" } });
const IDS = ["0001", "1", "16777217", "16777216", ""];
const store = {
  project: { epsg: 32609 }, collars: [collar("DH-23-001", 1000), collar("DH-23-002", 1100)], survey: [],
  assayElements: [{ symbol: "Au", unit: "ppm" }], surfaceElements: [{ symbol: "Au", unit: "ppb" }],
  assays: [...IDS.map((sample_id, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, sample_id, values: { Au: i / 10 } })),
    { hole_id: "DH-23-002", from: 0, to: 1, sample_id: "2", values: { Au: 0.5 } }], // this hole's every id looks like a plain number
  layers: { litho: [{ hole_id: "DH-23-001", from: 0, to: 5, value: "10" }, { hole_id: "DH-23-002", from: 0, to: 1, value: "V3" }] },
  surfaceSamples: IDS.map((sample_id, i) => ({ sample_id, x: 1000 + i, y: 2000, z: 300, values: { Au: i } })),
};

test("#5682 GeoH5: sample numbers come back as they were, on points and in the drillholes", async () => {
  const { elements } = projectGeoh5Elements(store);
  const { bytes, skipped } = await writeGeoh5(elements);
  assert.deepEqual(skipped, []);
  const back = await parseGeoh5(ab(bytes));
  const pts = back.elements.find((e) => e.kind === "points" && e.name === "Surface samples");
  assert.deepEqual([...pts.attributes.find((a) => a.name === "sample_id").values], IDS, "'0001' and '1' stay two samples; the long ones are not rounded");
  const holes = back.elements.filter((e) => e.kind === "drillhole").sort((a, b) => a.name.localeCompare(b.name)); // the file keeps objects under random ids: any order
  const ids = (h) => h.intervalSets.find((s) => s.columns.sample_id).columns.sample_id;
  assert.deepEqual([...ids(holes[0])], IDS);
  assert.deepEqual([...ids(holes[1])], ["2"], "text in every hole, not a number column beside the others' text");
  const lith = holes.map((h) => h.intervalSets.find((s) => s.columns.Lithology).columns.Lithology);
  assert.deepEqual(lith.map((v) => [...v]), [["10"], ["V3"]], "a code is text too");
  // read back as tables: the sample number stays beside its result
  const r = await geoh5ToProjectObjects(ab(bytes), 1e6, { baseName: "p" });
  const t = r.drillholeTables.map((f) => table(f.text)).find((rows) => rows[0].includes("sample_id"));
  const read = parseTableText(r.drillholeTables.find((f) => f.text.includes("sample_id")).text).rows;
  assert.deepEqual(read.filter((x) => x.hole_id === "DH-23-001").slice(0, 4).map((x) => x.sample_id), IDS.slice(0, 4), "and the table import keeps it as text");
  const c = t[0].indexOf("sample_id"), g = t[0].findIndex((h) => /^Au/.test(h));
  assert.ok(g > 0, `one table: ${t[0]}`);
  assert.deepEqual(t.filter((x) => x[0] === "DH-23-001").map((x) => [x[c], x[g]]), IDS.map((id, i) => [id, String(i / 10)]));
});

test("#5682 GeoH5: whole numbers a 32-bit float would round are written as integers; grades stay as they were", async () => {
  const { bytes } = await writeGeoh5([{ kind: "points", name: "P", vertices: [0, 0, 0, 1, 0, 0, 2, 0, 0], data: [{ name: "count", values: [16777217, null, 5] }, { name: "Cu", values: ["0.5", "", "12"] }, { name: "code", values: ["0010", "7", null] }] }]);
  const a = Object.fromEntries((await parseGeoh5(ab(bytes))).elements[0].attributes.map((x) => [x.name, [...x.values]]));
  assert.deepEqual(a.count, [16777217, NaN, 5]);
  assert.deepEqual(a.Cu, [0.5, NaN, 12]);
  assert.deepEqual(a.code, ["0010", "7", ""]);
});

test("#5682 OMF: sample numbers and collar ids are text", async () => {
  const { elements } = omfElementsFromProject(store);
  const p = await parseOMF(ab(await writeOMF({ name: "t", elements })));
  const of = (name, col) => [...p.elements.find((e) => e.name === name).attributes.find((a) => a.name === col).values].map((v) => v ?? "");
  assert.deepEqual(of("Surface samples", "sample_id"), IDS);
  assert.deepEqual(of("Collars", "tag_id"), ["007", "12"]);
  assert.deepEqual(of("Drillholes (intervals)", "sample_id").filter((v) => v !== ""), ["0001", "1", "16777217", "16777216", "2"]);
});

// a real path to a block with no value: a UBC-GIF DCIP2D line whose chargeability is no-data where the resistivity is not
const nullLine = () => {
  const mesh = parseDcip2dMesh("  3\n  -100.00  0.00  1\n  200.00  2\n  400.00  1\n\n  2\n  0.00  20.00  2\n  60.00  1\n");
  const con = parseDcip2dModel("  4  3\n 0.01 0.01 0.01 0.02\n 0.001 0.002 0.004 0.005\n 0.0005 0.0005 0.0005 0.0005\n", mesh);
  const chg = parseDcip2dModel("  4  3\n 0 -1.0E+30 12 13\n 3 4 5 6\n 7 8 9 10\n", mesh);
  const result = dcip2dSection({ mesh, con, chg, topElevation: 1000 });
  result.cells.support ||= result.cells.s.map(() => 1);
  return sectionCells(result, { u: [1, 0], scale: 1, at: (s) => [s, 0] }, "chargeability", 100);
};

test("#5683 a block with no value stays blank in OMF, GeoH5, VTK and UBC; a real 0 stays 0", async () => {
  const cells = nullLine(), nulls = cells.filter((c) => c.value == null).length;
  assert.equal(nulls, 1); assert.equal(cells.filter((c) => c.value === 0).length, 1);
  const model = { name: "IP", property: "Chargeability (mV/V)", cells };
  const { element: el } = volumeElementFromModel(model), zeros = (v) => [...v].filter((x) => x === 0).length, blanks = (v) => [...v].filter((x) => Number.isNaN(x)).length;
  assert.deepEqual([zeros(el.data[0].values), blanks(el.data[0].values)], [1, 1]);
  const omf = await parseOMF(ab(await writeOMF({ name: "t", elements: [el] })));
  const back = omfVolumeToCells(omf.elements[0]).cells;
  assert.equal(back.length, cells.length - 1, "the blank block is no block");
  assert.equal(back.filter((c) => c.value === 0).length, 1);
  const t = tensorFromCells(cells), ubc = ubcModelText(cells, t, "value").trim().split("\n").map(Number);
  assert.deepEqual([ubc.filter((v) => v === 0).length, ubc.filter((v) => v < -1000).length], [1, 1]);
  for (const m of [model, { ...model, section: { line: "L", azimuthDeg: 90, u: [1, 0], widthM: 100 } }, { ...model, cells: cells.map((c, i) => (i ? c : { ...c, dx: c.dx / 2 })) }]) {
    const { bytes } = blockModelToVtk(m), text = Buffer.from(bytes).toString("latin1"), at = text.indexOf("LOOKUP_TABLE default\n") + 21;
    const v = Array.from({ length: cells.length }, (_, i) => new DataView(bytes.buffer, bytes.byteOffset + at + i * 4, 4).getFloat32(0, false));
    assert.deepEqual([zeros(v), blanks(v)], [1, 1]);
  }
});

const gocad = (type, unit, body, z = "Depth") => [`GOCAD ${type} 1`, "HEADER {", "name:t", "}", "GOCAD_ORIGINAL_COORDINATE_SYSTEM", "NAME Default", ...(unit ? [`AXIS_UNIT ${unit}`] : []), `ZPOSITIVE ${z}`, "END_ORIGINAL_COORDINATE_SYSTEM", ...body, "END"].join("\n");
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.002, `${a} is not ${b}`);

test("#5684 GOCAD: depths in feet are read in metres, once, for every object; metres and an unnamed unit as before", () => {
  const body = ["VRTX 1 0 0 3280.84", "VRTX 2 10 0 0", "VRTX 3 0 10 0", "TRGL 1 2 3", "SEG 1 2"];
  const z = (unit, type = "VSet") => { const o = parseGocad(gocad(type, unit, body))[0]; return (o.points || o.lines[0])[0].z; };
  near(z('"m" "m" "ft"'), -1000); near(z("m m ft"), -1000); near(z('" m" " m" "ft"', "PLine"), -1000);
  near(z('"m" "m" "m"'), -3280.84); near(z(null), -3280.84); near(z('"m" "m" "unitless"'), -3280.84);
  near(z('"ft" "ft" "ftUS"'), -1000.002);
  const s = parseSolidFile("t.ts", gocad("TSurf", '"m" "m" "ft"', body));
  near(s.parts[0].positions[2], -1000); assert.match(s.note, /heights converted from ft to metres/);
  const vo = voxetGrid(parseVoxetHeader(gocad("Voxet", '"m" "m" "ft"', ["AXIS_O 0 0 3280.84", "AXIS_U 10 0 0", "AXIS_V 0 10 0", "AXIS_W 0 0 328.084", "AXIS_UNIT m m m", "AXIS_N 2 2 11"])));
  near(vo.first[2], -1000); near(Math.abs(vo.step[2]), 10);
  const h = parseSgridHeader(gocad("SGrid", '"m" "m" "ft"', ["AXIS_N 2 2 2", "POINTS_FILE p"]));
  const buf = new DataView(new ArrayBuffer(8 * 12)); buf.setFloat32(8, 3280.84, false);
  near(readSgridPoints(new Uint8Array(buf.buffer), h)[2], -1000);
});

test("#5684 the units are said: heights converted, and a file across the ground in another unit than the project", () => {
  const crs = (...u) => ({ axisUnits: u });
  try {
    setUnitsProject({ epsg: 32609 });
    assert.deepEqual(gocadUnitNotes([crs("m", "m", "m"), crs()]), []);
    assert.deepEqual(gocadUnitNotes([crs("m", "m", "ft"), crs("m", "m", "ft")]), ["Heights converted from ft to metres."]);
    assert.deepEqual(gocadUnitNotes([crs("ft", "ft", "m")]), ["Check the position: the file is in ft, the project in m."]);
    setUnitsProject({ epsg: 2225 }); // California zone 1, US survey feet
    assert.deepEqual(gocadUnitNotes([crs("ft", "ft", "m")]), []);
    assert.deepEqual(gocadUnitNotes([crs("m", "m", "m")]), ["Check the position: the file is in m, the project in ft."]);
    // GeoStrix's own files: feet across the ground now named, the elevations metres; an older one, that named metres for both, is not questioned
    const own = writeVSet("p", [{ x: 6000000, y: 2000000, z: 1200, values: [] }], [], { epsg: 2225 }).text;
    assert.match(own, /AXIS_UNIT "ft" "ft" "m"/);
    assert.equal(parseGocad(own)[0].points[0].z, 1200);
    const old = parseGocad(own.replace('"ft" "ft" "m"', '"m" "m" "m"'));
    assert.equal(old[0].points[0].z, 1200); assert.deepEqual(gocadUnitNotes(old.map((o) => o.crs)), []);
  } finally { setUnitsProject(null); }
  assert.equal(unitLine(1), 'AXIS_UNIT "m" "m" "m"');
  assert.match(writePLine("l", [[[0, 0, 0], [1, 1, 1]]], { epsg: 32609 }).text, /AXIS_UNIT "m" "m" "m"/);
});

const str = (...rows) => ["t,01-Jan-26,,t", "0, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000", ...rows, "0, 0.000, 0.000, 0.000,", "0, 0.000, 0.000, 0.000, END"].join("\n");
test("#5686 Surpac: a point with no elevation is left out and counted, not drawn at 0; a real 0 stays", () => {
  const r = parseSurpacStr(str("1, 0, 0, 1200", "1, 0, 10, 1201", "1, 0, 20, ,", "1, 0, 30, 1203", "1, 0, 40, 0", "0,0,0,0,", "2, 5, 0, ,", "2, 5, 10, abc", "0,0,0,0,", "1, 9, 0, 1300", "1, 9, 1, ,"), "s");
  const lines = r.specs[0].polylines.map((l) => l.map((p) => [p.x, p.z]));
  assert.deepEqual(lines, [[[0, 1200], [10, 1201]], [[30, 1203], [40, 0]]], "cut at the gap; 0 is an elevation");
  assert.equal(r.noZ, 3); assert.equal(r.segments, 3);
  const flat = r.specs[1];
  assert.deepEqual([flat.name, flat.useVertexZ, flat.polylines], ["s — no elevation", false, [[{ x: 0, y: 5 }, { x: 10, y: 5 }]]]);
  const plan = parseSurpacStr(str("1, 0, 0, ,", "1, 0, 10, ,", "1, 5, 10, 0"), "s"); // no elevation anywhere: a 2D plan, as before
  assert.deepEqual([plan.specs.length, plan.specs[0].useVertexZ, plan.specs[0].polylines[0].length, plan.noZ], [1, false, 3, 0]);
});

test("#5686 Surpac DTM: a triangle on a corner with no elevation is skipped and counted", () => {
  const text = str("1, 0, 0, 100", "1, 0, 10, 100", "1, 10, 0, 100", "1, 10, 10, ,");
  assert.ok(Number.isNaN(surpacStrPoints(text)[11]));
  const dtm = (faces) => ({ objects: [{ id: 1, shells: [{ faces }] }], skipped: 0 });
  const s = surpacDtmSolid(dtm([1, 2, 3, 2, 3, 4]), text);
  assert.equal(s.triangleCount, 1); assert.equal(s.skippedTriangles, 1); assert.match(s.note, /a corner with no elevation\): 1/);
  assert.throws(() => surpacDtmSolid(dtm([2, 3, 4]), text), /no elevations/);
});

test("#5687 GOCAD VSet: a value of -99999 is not the no-data value", () => {
  const { text } = writeVSet("p", [{ x: 0, y: 0, z: 0, values: [-99999, 1] }, { x: 1, y: 0, z: 0, values: [null, null] }], ["a", "b"]);
  assert.match(text, /NO_DATA_VALUES -999999 -99999/);
  assert.deepEqual(parseGocad(text)[0].points.map((p) => p.values), [[-99999, 1], [null, null]]);
});

test("#5685 / #5688 a file's own units: an OMF or .geoh5 not in metres is said; a data unit is kept and names the assay column", async () => {
  const el = { type: "points", name: "P", vertices: [0, 0, 0, 1, 1, 1], data: [] };
  const metres = await writeOMF({ name: "t", elements: [el] });
  assert.deepEqual((await omfToProjectObjects(ab(metres), 1e6)).notes, []);
  const feet = Buffer.from(metres); const i = feet.lastIndexOf('"units":"m"'); assert.ok(i > 0); feet.write('"units":"f"', i);
  assert.deepEqual((await omfToProjectObjects(ab(new Uint8Array(feet)), 1e6)).notes, ["Coordinates in f: used as they are, not converted."]);
  const { elements } = projectGeoh5Elements(store);
  for (const e of elements) for (const d of e.data || []) if (d.name === "Au_ppm") d.name = "Au"; // another program's file: the unit in its own field only
  const { bytes } = await writeGeoh5(elements, { distanceUnit: "feet" });
  const r = await geoh5ToProjectObjects(ab(bytes), 1e6, { baseName: "p" });
  assert.ok(r.notes.includes("Coordinates in feet: used as they are, not converted."));
  assert.ok(r.drillholeTables.some((f) => table(f.text)[0].includes("Au_ppm")), r.drillholeTables.map((f) => table(f.text)[0]).join(" | "));
  const p = (await parseGeoh5(ab(bytes))).elements.find((e) => e.name === "Surface samples");
  assert.equal(p.attributes.find((a) => a.name === "Au_ppb").units, "ppb");
  const again = projectGeoh5Elements({ project: {}, omfObjects: r.omfObjects }).elements.find((e) => e.name === "Surface samples");
  assert.equal(again.data.find((d) => d.name === "Au_ppb").units, "ppb");
  assert.deepEqual([...again.data.find((d) => d.name === "sample_id").values], IDS);
});
