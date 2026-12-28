// TASKS.csv #4239 / #4243 / #4248 / #4250 / #4251 / #4252 / #4253 (the #4143 Complete GeoStrix review on Kendal, Geophysics): synthetic values and channel NAMES only (nothing from the BC ARIS cut).
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { guessGeophysColumns, isGpsAltitudeName } from "../src/lib/geophysColumns.js";
import { guessXyzChannels, parseXYZ } from "../src/lib/geosoft.js";
import { methodWithHint, doorMismatch, guessSurveyMethod } from "../src/lib/geophysSurveyTools.js";
import { surveyGridDefaults } from "../src/lib/surveyGridDefaults.js";
import { inversionAreaBox, rowsInBox } from "../src/lib/inversionArea.js";
import { surveyLines, lineProfile } from "../src/lib/lineProfile.js";
import { ternaryChoices } from "../src/lib/rasterMethod.js";
import { tableRefusal } from "../src/lib/tableRefusal.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");

// ---------- #4239
const KENDAL_LIKE = ["Line", "Flight", "Date", "Time", "X_WGS84", "Y_WGS84", "Galt", "DTM", "Lalt", "Ralt", "Basemag", "Mag_raw", "TMI", "IGRF", "Inclin", "Declin"]; // the NAMES of an airborne file's channels
test("#4239 the sensor's GPS altitude (Galt, GPS_Alt, Alt_GPS, MSL_Alt) is proposed for Z; never a laser or radar clearance, the terrain or a barometric height", () => {
  for (const h of ["Galt", "GPS_Alt", "Alt_GPS", "MSL_Alt", "GPS height", "GpsAlt", "ASL_alt"]) assert.equal(isGpsAltitudeName(h), true, h);
  for (const h of ["Lalt", "Ralt", "RadAlt", "Radar_Alt", "Laser_Alt", "Clearance", "DTM", "DEM", "Terrain", "Baro_Alt", "Palt", "AGL", "TMI", "X_WGS84", "Line"]) assert.equal(isGpsAltitudeName(h), false, h);
  assert.equal(guessGeophysColumns(KENDAL_LIKE).z, "Galt");
  assert.equal(guessGeophysColumns(["X", "Y", "TMI", "Lalt", "DTM"]).z, "", "a laser clearance and the terrain are not an elevation: no proposal");
  assert.equal(guessGeophysColumns(["X", "Y", "Elevation", "Galt", "TMI"]).z, "Elevation", "a plain elevation column still wins");
});

test("#4239 the .xyz channel guess proposes Galt too, from the numbers that are really there", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ Line: 1000, X_WGS84: 540000 + i, Y_WGS84: 6040000 + i * 1.1, Galt: 915 + Math.sin(i / 5), DTM: 878 + i * 0.1, Lalt: 37 + Math.cos(i / 4), TMI: 55000 + i }));
  const g = guessXyzChannels(Object.keys(rows[0]), rows);
  assert.equal(g.z, "Galt");
  assert.equal(g.value, "TMI");
  const flat = rows.map((r) => ({ ...r, Galt: 915 })); // a constant column is no channel to read
  assert.notEqual(guessXyzChannels(Object.keys(flat[0]), flat).z, "Galt");
});

test("#4239 the import notice names the elevation, or says why the points will not be drawn", () => {
  const g = read("src/modules/GeophysicsModule.jsx");
  assert.match(g, /Elevation: \{col\} \(GPS altitude, possibly above the ellipsoid\)\./); // a GPS height can be above the ellipsoid, not sea level (#484 left Z to the user for that reason): proposed, and named
  assert.match(g, /No elevation: not drawn in 3D\./);
  assert.match(g, /\{v\}\.\{zNote\}\{doorNote\}\{reprojectNote\}/);
});

// ---------- #4243
test("#4243 readings on lines open on minimum curvature (magnetics, gravity); scattered stations and other methods stay on IDW", () => {
  const onLines = [];
  for (let l = 0; l < 6; l++) for (let k = 0; k < 120; k++) onLines.push({ x: 540000 + l * 100, y: 6040000 + k * 1.1, value: 55000 + k, line: String(1000 + l * 10) });
  const d = surveyGridDefaults(onLines);
  assert.match(d.basis, /line/, `basis ${d.basis}`);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const scattered = Array.from({ length: 300 }, () => ({ x: 540000 + rnd() * 900, y: 6040000 + rnd() * 900, value: 55000 + rnd() * 50 }));
  assert.doesNotMatch(surveyGridDefaults(scattered).basis, /line/);
  const g = read("src/modules/GeophysicsModule.jsx");
  assert.match(g, /const \[idwMethodPick, setIdwMethod\] = useKeptState|const \[idwMethodPick, setIdwMethod\] = useState\(null\)/);
  assert.match(g, /const idwAutoMethod = idwSuggest && \/line\/\.test\(idwSuggest\.basis \|\| ""\) && \["mag", "grav"\]\.includes\(SURVEY_METHODS\[geophysSurveys\[idwKey\]\?\.method\]\?\.group\) \? "mincurv" : "idw";/);
  assert.match(g, /const idwMethod = idwMethodPick \|\| idwAutoMethod;/);
});

// ---------- #4248
test("#4248 a column that names its own method wins over the door; a weak name or none keeps the door's (#3400)", () => {
  assert.equal(methodWithHint("mag", "grav", { header: "TMI" }), "mag", "TMI at the Gravity door is magnetics");
  assert.deepEqual(doorMismatch("mag", "grav", "TMI"), { kind: "Magnetics (TMI)", door: "Gravity" });
  assert.equal(methodWithHint("grav", "mag", { header: "Bouguer" }), "grav");
  assert.equal(methodWithHint("rad_k", "mag", { header: "K" }), "mag", "a lone K stays with the door");
  assert.equal(methodWithHint("rad_k", "mag"), "mag", "no header given: as before");
  assert.equal(methodWithHint(null, "grav", { header: "Value" }), "grav");
  assert.equal(doorMismatch("grav_fa", "grav", "FA_mGal"), null, "its own kind: nothing to say");
  assert.equal(guessSurveyMethod("TMI"), "mag");
  assert.match(read("src/modules/GeophysicsModule.jsx"), /reads as \{kind\}: imported as \{kind\}\./);
});

// ---------- #4250
test("#4250 the inversion area: the whole survey, the drillholes and a margin, or typed corners; the stations follow it", () => {
  const rows = []; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) rows.push({ x: i * 100, y: j * 100, value: 1 });
  const collars = [{ x: 400, y: 400 }, { x: 600, y: 500 }];
  assert.equal(inversionAreaBox({ mode: "all" }, collars), null);
  assert.equal(rowsInBox(rows, null).length, 121);
  const holes = inversionAreaBox({ mode: "holes", pad: "150" }, collars);
  assert.deepEqual(holes, { xmin: 250, ymin: 250, xmax: 750, ymax: 650 });
  assert.equal(rowsInBox(rows, holes).length, 5 * 4, "x 300..700 (5) by y 300..600 (4)");
  assert.deepEqual(inversionAreaBox({ mode: "holes", pad: "0" }, collars), { xmin: 400, ymin: 400, xmax: 600, ymax: 500 });
  assert.equal(inversionAreaBox({ mode: "holes", pad: "100" }, []).error, "no collars");
  const typed = inversionAreaBox({ mode: "typed", xmin: "100", ymin: "100", xmax: "300", ymax: "200" }, []);
  assert.equal(rowsInBox(rows, typed).length, 3 * 2);
  assert.equal(inversionAreaBox({ mode: "typed", xmin: "300", ymin: "100", xmax: "100", ymax: "200" }, []).error, "not a rectangle");
  assert.equal(inversionAreaBox({ mode: "typed", xmin: "1", ymin: "", xmax: "3", ymax: "4" }, []).error, "incomplete");
  assert.equal(rowsInBox(rows, { error: "x" }).length, 121, "an unusable choice leaves the whole survey");
  const p = read("src/components/InversionPanel.jsx");
  assert.match(p, /const surveyRows = useMemo\(\(\) => rowsInBox\(surveyRowsAll, areaBox\), \[surveyRowsAll, areaBox\]\);/);
  assert.match(p, /\(rows\.length > 0 \|\| surveyRowsAll\.length > 0\)/, "an area with no station in it keeps the pane, so it can be changed");
});

// ---------- #4251
test("#4251 the four Fine-tune selects take the rest of their row (since #5779 they show the whole choice, wrapped, instead of clipping it)", () => {
  const p = read("src/components/InversionPanel.jsx");
  for (const lab of ["Inversion mesh", "Base level removed before inverting", "Magnetization", "Model style"]) {
    const re = new RegExp(`<RowPick [^\\n]*aria-label=\\{tr\\("${lab}"\\)\\}`);
    assert.match(p, re, lab);
  }
});

// ---------- #4252
test("#4252 a line's profile: along-line distance, neighbours aligned by where they lie (a line flown the other way too), ties kept apart", () => {
  const pts = [];
  const add = (line, xs, v0, dv) => xs.forEach((x, i) => pts.push({ x, y: 6040000 + (Number(line) % 100), value: v0 + dv * i, line: String(line), fid: i }));
  add(1000, [0, 10, 20, 30, 40], 100, 1); // flown east
  add(1010, [40, 30, 20, 10, 0], 110, 1); // the next, flown west: its values 110..114 are at x 40..0
  add(1020, [0, 10, 20, 30, 40], 120, 1);
  add("Tie 5000", [0, 10, 20], 500, 1);
  const lines = surveyLines(pts);
  assert.deepEqual(lines.map((l) => l.key), ["1000", "1010", "1020", "Tie 5000"], "traverse lines by number, the tie line last");
  assert.deepEqual(lines.map((l) => l.tie), [false, false, false, true]);
  assert.equal(lines.find((l) => l.key === "1000").n, 5);
  const p = lineProfile(lines, "1010", { neighbours: 2 });
  assert.equal(p.length, 40);
  // 1010 starts at x = 40 and runs west: its distance is measured from there, along its own direction
  assert.deepEqual(p.series, [[0, 110], [10, 111], [20, 112], [30, 113], [40, 114]]);
  assert.equal(p.neighbours.length, 2);
  // 1000 was flown east: the reading at x = 40 (value 104) lies at distance 0 of 1010's axis, the one at x = 0 (value 100) at 40
  assert.deepEqual(p.neighbours.find((n) => n.key === "1000").series, [[0, 104], [10, 103], [20, 102], [30, 101], [40, 100]]);
  assert.deepEqual(p.neighbours.find((n) => n.key === "1020").series, [[0, 124], [10, 123], [20, 122], [30, 121], [40, 120]]);
  assert.equal(p.d0, 0); assert.equal(p.d1, 40);
  assert.equal(p.v0, 100, "the value axis spans the neighbours too"); assert.equal(p.v1, 124);
  assert.equal(lineProfile(lines, "Tie 5000", { neighbours: 2 }).neighbours.length, 0, "a tie line has no traverse neighbours");
  assert.equal(lineProfile(lines, "nope"), null);
  assert.deepEqual(surveyLines([{ x: 1, y: 2, value: 3 }]), [], "no line column: no lines");
  assert.match(read("src/modules/GeophysicsModule.jsx"), /\{profFor === sv\.key && <Suspense fallback=\{null\}><LineProfileBox survey=\{sv\.key\} rows=\{rows\}/);
});

// ---------- #4253
test("#4253 (12) an imported grid named for another product is marked '(not radiometric)' in the ternary lists", () => {
  const rasters = [{ id: 1, name: "23141_Kendal_TMI_25m.grd" }, { id: 2, name: "23141_Kendal_RTP_25m.grd" }, { id: 3, name: "23141_Kendal_DTM_25m.grd" }, { id: 4, name: "Kendal_eTh_25m.grd" }, { id: 5, name: "survey.grd" }];
  const c = ternaryChoices(rasters, "th", () => null);
  const other = (n) => c.find((x) => x.raster.name === n).other;
  assert.equal(other("23141_Kendal_TMI_25m.grd"), true);
  assert.equal(other("23141_Kendal_RTP_25m.grd"), true);
  assert.equal(other("23141_Kendal_DTM_25m.grd"), true);
  assert.equal(other("Kendal_eTh_25m.grd"), false);
  assert.equal(other("survey.grd"), false, "an unnamed one is not marked");
  assert.equal(c[0].raster.name, "Kendal_eTh_25m.grd", "the thorium grid first");
});

test("#4253 (5) a table with no number in any column is not a survey; (4) a lone .txt is said to need its survey file", () => {
  const manifest = [{ file: "a.xyz", description: "line data", licence: "test", note: "x" }, { file: "b.xyz", description: "grids", licence: "test", note: "y" }];
  assert.match(tableRefusal("MANIFEST.csv", ["file", "description", "licence", "note"], manifest, "point"), /has no numbers: not a survey/);
  assert.equal(tableRefusal("ok.csv", ["x", "y", "v"], [{ x: 1, y: 2, v: 3 }], "point"), null);
  assert.equal(tableRefusal("ok.csv", ["x", "y", "v"], [{ x: "1,5", y: "2", v: "3" }], "point"), null, "comma decimals are numbers");
  assert.match(read("src/modules/GeophysicsModule.jsx"), /a GPS file needs a survey file beside it/);
});

test("#4253 (2) (3) (6) (7) (8) (10) (11) wiring: separators, the kept pane, the picker's widths, plain-number ranges, the Use-it floor, one notice for a set, the unit with the method", () => {
  const g = read("src/modules/GeophysicsModule.jsx"), r = (read("src/modules/RasterModule.jsx") + moved("RasterModule")), c = read("src/components/RasterColourControls.jsx"), i = read("src/components/InversionPanel.jsx");
  assert.match(g, /rows: rows\.length\.toLocaleString\(\) \/\* #4253 \(2\) \*\//);
  assert.match(g, /skipped: skipped\.toLocaleString\(\) \/\* #4253 \(2\) \*\//);
  assert.match(g, /useKeptState\(keptScope, "geophysics\.pane", "points"\)/);
  assert.match(g, /useKeptState\(keptScope, "geophysics\.methodHint", null\)/);
  assert.match(g, /flex: "1 1 160px", minWidth: 0, maxWidth: "100%" \}\}/, "the picker's selects drop under their label, not 60 px wide");
  assert.match(g, /overflowWrap: "anywhere" \/\* #4253 \(6\)/);
  assert.match(r, /nr\.colourRange\.map\(sig3\)/);
  assert.match(r, /const sig3 = \(v\) => Number\(Number\(v\)\.toPrecision\(3\)\)\.toLocaleString/);
  assert.match(r, /if \(set\.images\.length > 1\) \{/);
  assert.match(r, /Imported \{n\} of \{total\} grids\./);
  assert.match(c, /unit: SURVEY_METHODS\[v\]\.units/);
  assert.match(i, /\{tr\("Use it"\)\}/);
  assert.match(i, /aria-label=\{tr\("Max iterations"\)\}/);
  assert.match(i, /aria-label=\{tr\("Hide cells below support"\)\}/);
  const sig3 = (v) => Number(Number(v).toPrecision(3)).toLocaleString(undefined, { maximumFractionDigits: 10 });
  assert.equal(sig3(54900), "54,900"); // toPrecision alone gave '5.49e+4'
  assert.equal(sig3(-215.4), "-215");
  assert.equal(sig3(0.08921), "0.0892");
});

test("#4253 (9) a Tie line header in a .xyz is a header (in #4158 too): the magnetic file's 189,706 'rows' were 189,699 readings", () => {
  const text = ["/ X Y Z TMI", "Line  1010", "100 200 5 55000", "Tie  10010.1", "100 210 5 55001", "Line  1020", "110 200 5 55002"].join("\n");
  assert.equal(parseXYZ(text).rows.length, 3);
});
