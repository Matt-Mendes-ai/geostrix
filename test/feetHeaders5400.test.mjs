// TASKS.csv #5400 — columns that say feet were read as metres. The unit a header (or a row of units) states, and what an import does with it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeArrayBuffer } from "geotiff";
import { headerUnit, readUnitRow, unitPlan, unitLine, coordinateLine, importUnitPlan, assayUnitPlan, FT_US } from "../src/lib/headerUnits.js";
import { parseDEMFiles, demVertical } from "../src/lib/raster.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
import { transformImportRows } from "../src/lib/localGrid.js";
import { guessMapping, guessColumn, INTERVAL_TO_ALIASES } from "../src/lib/layersImport.js";
import { looksLikeAssay } from "../src/lib/viewer/importHelpers.js";
import { looksLikeLogTable } from "../src/lib/downholeLogChannels.js";
import { guessTargetFor } from "../src/lib/layersImport.js";

const FEET_NAMES = ["elev_ft", "depth_ft", "Elevation (ft)", "From (ft)", "To [FT]", "Depth (feet)", "DEPTH_FEET", "Max Depth ft.", "DepthFt",
  "FromFT", "ElevFeet", "depth in feet", "ft_depth", "RL_ftRL", "Elev (ft ASL)", "elev_fasl", "Depth (')", "prof_pies", "Z_ft_approx", "Length-ft"];
const US_NAMES = ["Z_USFT", "elev_us_ft", "Elevation (US survey feet)", "RL (ftUS)", "Elev US ft"];
const METRE_NAMES = ["elev_m", "From (m)", "Depth (metres)", "RL_mRL", "Elevation masl", "depth_m", "From_M", "To m", "rec_m"];
const SILENT = ["from", "to", "Depth", "Elevation", "Z", "m_from", "mFrom", "M", "ft", "Ft", "left", "Left_Depth", "shaft", "shaft_id", "draft_no",
  "Drift", "soft", "lift", "After", "Aft", "FT_code", "ft_no", "Bit_size", "sg_lb/ft3", "gamma_cps/ft", "Area_ft2", "g/m3", "SI/m",
  "depth_m_ft", "Depth (m) [was ft]", ""];

test("#5400 a header states feet", () => { for (const h of FEET_NAMES) assert.equal(headerUnit(h), "ft", h); });
test("#5400 a header states US survey feet", () => { for (const h of US_NAMES) assert.equal(headerUnit(h), "usft", h); });
test("#5400 a header states metres", () => { for (const h of METRE_NAMES) assert.equal(headerUnit(h), "m", h); });
test("#5400 look-alikes and bare names state nothing", () => { for (const h of SILENT) assert.equal(headerUnit(h), null, h); });

const HEAD = ["hole_id", "easting", "northing", "elevation", "max_depth"];
test("#5400 a row of units is read as units", () => {
  const r = readUnitRow(HEAD, [{ hole_id: "", easting: "m", northing: "m", elevation: "ft", max_depth: "ft" }, { hole_id: "A", easting: 1, northing: 2, elevation: 3, max_depth: 4 }]);
  assert.deepEqual(r.units, { easting: "m", northing: "m", elevation: "ft", max_depth: "ft" });
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].hole_id, "A");
});
test("#5400 a real first row is never taken for units", () => {
  const rows = (first) => [first, { hole_id: "B", easting: 1, northing: 2, elevation: 3, max_depth: 4 }];
  for (const first of [
    { hole_id: "A", easting: "m", northing: "m", elevation: "ft", max_depth: "ft" }, // a hole id is not a unit word
    { hole_id: "", easting: 400100, northing: "", elevation: "ft", max_depth: "" }, // a number
    { hole_id: "", easting: "m", northing: "m", elevation: "", max_depth: "" }, // nothing under a depth or elevation column
    { hole_id: "", easting: "", northing: "", elevation: "", max_depth: "" },
  ]) assert.equal(readUnitRow(HEAD, rows(first)), null, JSON.stringify(first));
});

const collars = { hole_id: "id", x: "e", y: "n", z: "elev_ft", length: "depth_ft" };
const logs = { hole_id: "id", from: "from_ft", to: "to_ft" };
test("#5400 every column says feet: all converted", () => {
  const p = unitPlan(collars, {});
  assert.equal(p.mode, "ft");
  assert.deepEqual(p.units, { length: "ft", z: "ft" });
});
test("#5400 metre headers and silent headers are metres, as before", () => {
  assert.equal(unitPlan({ from: "from_m", to: "to_m" }, {}).mode, "m");
  assert.equal(unitPlan({ z: "Elevation", length: "Depth" }, {}).mode, "m");
  assert.equal(unitPlan({ from: "from_m", to: "to_m" }, { crsFeet: true }).mode, "m");
});
test("#5400 a depth with no unit follows the other depths, the elevation does not", () => {
  const p = unitPlan({ from: "from", to: "to_ft", z: "elevation" }, {});
  assert.deepEqual(p.units, { from: "ft", to: "ft", z: "m" });
  assert.equal(p.mode, "headers");
  assert.deepEqual(p.unsaid, ["from", "z"]);
  // and a feet elevation does not make the depths feet
  assert.deepEqual(unitPlan({ length: "max_depth", z: "elev_ft" }, {}).units, { length: "m", z: "ft" });
});
test("#5400 columns that disagree are each read by their own", () => {
  const p = unitPlan({ from: "from_ft", to: "to_ft", z: "elev_m" }, {});
  assert.equal(p.mode, "headers");
  assert.deepEqual(p.units, { from: "ft", to: "ft", z: "m" });
  assert.deepEqual(unitPlan({ from: "from_ft", to: "to_m" }, {}).units, { from: "ft", to: "m" });
});
test("#5400 a feet CRS and no unit in the header: asked", () => {
  const p = unitPlan({ z: "Elevation", length: "Depth" }, { crsFeet: true });
  assert.equal(p.mode, "ask");
  assert.deepEqual(p.ask, ["length", "z"]);
  // depths say feet, the elevation says nothing
  const q = unitPlan({ length: "depth_ft", z: "elevation" }, { crsFeet: true });
  assert.equal(q.mode, "ask");
  assert.deepEqual(q.ask, ["z"]);
});
test("#5400 the person's choice wins over the header and the CRS", () => {
  assert.deepEqual(unitPlan(collars, { choice: "m" }).units, { length: "m", z: "m" });
  assert.deepEqual(unitPlan({ z: "elev_m", length: "depth_m" }, { choice: "ft" }).units, { length: "ft", z: "ft" });
  assert.equal(unitPlan({ z: "Elevation" }, { choice: "ft", crsFeet: true }).mode, "ft");
});
test("#5400 a unit row states a column's unit", () => {
  const p = unitPlan({ z: "elevation", length: "max_depth" }, { rowUnits: { elevation: "ft", max_depth: "ft" } });
  assert.equal(p.mode, "ft");
});
test("#5400 conversion: depths by 0.3048, a US survey elevation by 1200/3937, metres untouched", () => {
  const rows = [{ elev: 1000, depth: 500, x: 10, y: 20 }];
  const m = { z: "elev", length: "depth", x: "x", y: "y" };
  const out = transformImportRows(rows, m, { units: { z: "usft", length: "usft" } }).rows[0];
  assert.equal(out.elev, 1000 * FT_US);
  assert.equal(out.depth, 500 * 0.3048);
  assert.equal(out.x, 10);
  const mixed = transformImportRows(rows, m, { units: { z: "m", length: "ft" } }).rows[0];
  assert.equal(mixed.elev, 1000);
  assert.equal(mixed.depth, 500 * 0.3048);
});

test("#5400 the dialog's line names what differs from metres; the whole account is its tooltip", () => {
  const said = (mapping, opts = {}) => unitLine(unitPlan(mapping, opts), opts.choice);
  assert.deepEqual(said(collars), { line: "Feet: Length, Elevation.", tip: "Feet: Length, Elevation." });
  assert.deepEqual(said({ from: "from_ft", to: "to", z: "elevation" }), { line: "Feet: From, To. Metres: Elevation (no unit).", tip: "Feet: From, To (no unit). Metres: Elevation (no unit)." });
  assert.deepEqual(said({ from: "from_ft", to: "to_ft", z: "elev_m" }), { line: "Feet: From, To.", tip: "Feet: From, To. Metres: Elevation." });
  assert.equal(said(collars, { choice: "m" }).line, "Metres: Length, Elevation.");
  assert.equal(said({ z: "Elevation" }, { crsFeet: true }).line, "Elevation: feet or metres?");
  assert.equal(said({ from: "from_m", to: "to_m" }).line, "");
  assert.equal(said({ z: "Elevation", length: "Depth" }).line, "");
  assert.equal(coordinateLine({ x: "east_ft", y: "north_ft" }, null, false), "east_ft, north_ft in feet: check Source CRS.");
  assert.equal(coordinateLine({ x: "east_ft", y: "north" }, null, true), "");
});
test("#5400 only the columns the chosen table reads are planned", () => {
  const data = { target: "litho", mapping: { from: "from_ft", to: "to_ft", z: "elev_m" } };
  assert.deepEqual(importUnitPlan(data, false).units, { from: "ft", to: "ft" });
  assert.deepEqual(assayUnitPlan({ mapping: { from: "From (ft)", to: "To (ft)" } }, false).units, { from: "ft", to: "ft" });
});

test("#5400 a terrain's vertical unit, as its keys state it", () => {
  const demVerticalUnit = (keys) => demVertical(keys).unit; // #5514
  assert.equal(demVerticalUnit({ VerticalUnitsGeoKey: 9001, VerticalCSTypeGeoKey: 6360 }), "m");
  assert.equal(demVerticalUnit({ VerticalUnitsGeoKey: 9002 }), "ft");
  assert.equal(demVerticalUnit({ VerticalUnitsGeoKey: 9003 }), "usft");
  assert.equal(demVerticalUnit({ VerticalCSTypeGeoKey: 6360 }), "usft");
  assert.equal(demVerticalUnit({ VerticalCSTypeGeoKey: 8228 }), "ft");
  assert.equal(demVerticalUnit({}), null);
});
const N = 9;
async function dem(value, keys) {
  const values = new Float32Array(N * N).fill(value);
  const buf = await writeArrayBuffer(values, { width: N, height: N, BitsPerSample: [32], SampleFormat: [3], SamplesPerPixel: [1], PhotometricInterpretation: 1,
    ModelPixelScale: [20, 20, 0], ModelTiepoint: [0, 0, 0, 399600, 6000800, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ...keys });
  return [new File([buf], "dem.tif")];
}
const ground = async (value, keys, epsg, askUnit) => parseDEMFiles(await dem(value, keys), epsg, null, { gridMax: 9, askUnit });
test("#5400 a feet terrain comes in as metres; a metre terrain is as it was", async () => {
  const feet = await ground(1000, { ProjectedCSTypeGeoKey: 26909, VerticalUnitsGeoKey: 9002 }, 26909);
  assert.ok(Math.abs(feet.elevations[0] - 304.8) < 0.001, String(feet.elevations[0]));
  assert.equal(feet.fromFeet, true);
  const metres = await ground(1000, { ProjectedCSTypeGeoKey: 26909, VerticalUnitsGeoKey: 9001 }, 26909);
  assert.equal(metres.elevations[0], 1000);
  assert.equal(metres.fromFeet, false);
  const silent = await ground(1000, { ProjectedCSTypeGeoKey: 26909 }, 26909, () => assert.fail("a metre CRS asks nothing"));
  assert.equal(silent.elevations[0], 1000);
});
test("#5400 a feet horizontal CRS: a stated metre is honoured, silence is asked", async () => {
  const stated = await ground(1000, { ProjectedCSTypeGeoKey: 2227, VerticalUnitsGeoKey: 9001 }, 2227, () => assert.fail("metres are stated"));
  assert.equal(stated.elevations[0], 1000);
  let asked = 0;
  const feet = await ground(1000, { ProjectedCSTypeGeoKey: 2227 }, 2227, async () => { asked++; return "ft"; });
  assert.equal(asked, 1);
  assert.ok(Math.abs(feet.elevations[0] - 304.8) < 0.001);
  assert.equal(await ground(1000, { ProjectedCSTypeGeoKey: 2227 }, 2227, async () => null), null); // dismissed: nothing
});

test("#5400 every way in converts: the dialog, a queued drop, a database reload, assays and a LAS", () => {
  const src = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  const pipe = src("../src/modules/viewer/importPipelineImpl.js");
  assert.match(pipe, /const inMetres = await prepared\(modalData\)/);
  assert.match(pipe, /const data = await prepared\(\{ \.\.\.rec\.choices/);
  assert.match(pipe, /transformImportRows\(out\.allRows, data\.mapping/); // the rows read again, not the sample of a big log
  assert.match(src("../src/modules/GeochemModule.jsx"), /from: fromOf\(r\), to: toOf\(r\)/);
  assert.match(src("../src/lib/viewer/importHelpers.js"), /units: \{ depth: "m" \}/);
});

test("#5400 From / To columns that end in feet are matched like the metre ones", () => {
  for (const [from, to] of [["from_ft", "to_ft"], ["From_Feet", "To_Feet"], ["depth_from_ft", "depth_to_ft"]]) {
    const m = guessMapping("litho", ["hole_id", from, to, "lithology"]);
    assert.deepEqual([m.from, m.to], [from, to]);
    assert.ok(looksLikeAssay(["hole_id", from, to, "sample_id", "Au_ppm"]), `${from} / ${to} with a sample and an element`);
  }
  assert.equal(guessColumn(["hole_id", "photo_ft"], INTERVAL_TO_ALIASES), "", "a word ending in to is not a To column");
});

test("#5400 a log's units row is read whatever units its channels are in", () => {
  const headers = ["hole_id", "depth", "gamma_api", "resistivity_ohmm", "sonic"];
  const data = { hole_id: "SYN-1", depth: 1.5, gamma_api: 40, resistivity_ohmm: 900, sonic: 55 };
  for (const [gamma, res, sonic] of [["api", "ohmm", "us/ft"], ["API", "ohm.m", "us/m"], ["cps", "mv/v", ""]]) {
    const got = readUnitRow(headers, [{ hole_id: "", depth: "ft", gamma_api: gamma, resistivity_ohmm: res, sonic }, data]);
    assert.deepEqual([got?.rows, got?.units], [[data], { depth: "ft" }], `${gamma} ${res} ${sonic}`);
  }
  assert.equal(readUnitRow(headers, [data]), null, "a first reading stays");
  assert.equal(readUnitRow(headers, [{ ...data, depth: "ft" }]), null, "a row with a number in it stays");
  assert.equal(readUnitRow(headers, [{ hole_id: "SYN-1", depth: "", gamma_api: "m" }]), null, "nothing under a depth: stays");
});

test("#5400 a log with its depth in feet is still a log", () => {
  for (const depth of ["depth_ft", "Depth (ft)", "DEPTH_FEET"]) {
    const headers = ["hole_id", depth, "gamma_api", "resistivity_ohmm"];
    const rows = Array.from({ length: 30 }, (_, i) => ({ hole_id: "SYN-1", [depth]: i + 1, gamma_api: 40, resistivity_ohmm: 900 }));
    assert.ok(looksLikeLogTable(headers, rows), depth);
    assert.equal(guessTargetFor(headers, "log.csv", rows), "custom", depth);
  }
});
