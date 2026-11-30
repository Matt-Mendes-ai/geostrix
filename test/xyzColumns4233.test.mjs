// TASKS.csv #4233 (Kendal review) — the .xyz column picker took the first column whose name CONTAINED 'x' ('GPSFix', a constant fix flag of 2, before 'X_WGS84') and
// 'lat' ('Lat_deg' before 'Y_WGS84'), read them as WGS 84 longitude / latitude and stored the survey about 7,400 km away. The .xyz doors now use the CSV door's
// word match (projected before geographic) and never propose a constant column. Synthetic columns and readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessXyColumns } from "../src/lib/geophysColumns.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// an airborne line file's columns in alphabetical order, as a contractor export writes them
const cols = ["col01", "DATE", "DTM", "FLT", "Galt", "GPSFix", "GPStime", "Heading", "Index", "K_pct", "Lat_deg", "Lon_deg", "Max", "TC", "X_WGS84", "XTE_m", "Y_WGS84"];
const rows = Array.from({ length: 50 }, (_, i) => ({ GPSFix: 2, Index: i, Max: 9, Lat_deg: 54.5 + i * 1e-4, Lon_deg: -128.3 + i * 1e-4, X_WGS84: 500000 + i * 10, Y_WGS84: 6000000 + i * 5, XTE_m: 0.3 * (i % 3), TC: 1 + i }));

test("#4233 the projected pair, not the first name containing x or lat", () => {
  assert.deepEqual(guessXyColumns(cols, rows), { x: "X_WGS84", y: "Y_WGS84" });
  assert.deepEqual(guessXyColumns(cols, []), { x: "X_WGS84", y: "Y_WGS84" }, "names alone give the same pair");
});

test("#4233 longitude / latitude only when that is all there is; a constant column is never a coordinate", () => {
  const geo = ["GPSFix", "Lat_deg", "Lon_deg", "TC"];
  assert.deepEqual(guessXyColumns(geo, rows), { x: "Lon_deg", y: "Lat_deg" });
  // an X column that holds one value (a header-only placeholder) gives way to the next candidate
  const flat = rows.map((r) => ({ ...r, X: 0 }));
  assert.deepEqual(guessXyColumns(["X", "Easting", "Y_WGS84", "TC"], flat.map((r) => ({ ...r, Easting: r.X_WGS84 }))), { x: "Easting", y: "Y_WGS84" });
  // a sample from one north-south line holds one X: with no other X candidate, the name match stands (found live: the sample of a big file is its first line)
  const ns = rows.map((r) => ({ ...r, X_WGS84: 500000 }));
  assert.deepEqual(guessXyColumns(["GPSFix", "X_WGS84", "Y_WGS84", "TC"], ns), { x: "X_WGS84", y: "Y_WGS84" });
  // nothing that reads as a coordinate: nothing proposed (the picker asks), not a substring guess
  assert.deepEqual(guessXyColumns(["GPSFix", "Index", "Max", "TC"], rows), { x: "", y: "" });
});

test("#4233 every .xyz door uses it; the substring guesser is gone", () => {
  const g = read("../src/modules/GeophysicsModule.jsx");
  assert.doesNotMatch(g, /XY_NAME_HINTS|const guessColumn = /);
  assert.ok(g.includes('const xyGuess = (columns, rows, headerless = false) => (headerless ? { x: columns[0] || "", y: columns[1] || "" } : guessXyColumns(columns, rows));'));
  assert.equal((g.match(/xyGuess\(columns, (sample|parsedRows|rows)/g) || []).length, 5, "the streamed and whole-file .xyz doors, the several-files door and the GDF door");
});
