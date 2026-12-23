// TASKS.csv #5389 (Codex audit 2, A2-006 / A2-010) — number boxes and imports read hexadecimal text as a number: typedAngles('0x10') was 16,
// readShellCutoffs('0x10') kept 16 with nothing named as wrong, and so for a GPX attribute and a structure sheet. One strict reader now.
import test from "node:test";
import assert from "node:assert/strict";
import { decimal } from "../src/lib/decimal.js";
import { num, NULL_SENTINELS } from "../src/lib/layersImport.js";
import { parseBaseStation } from "../src/lib/diurnal.js";
import { typedAngles, typed } from "../src/lib/plannedImport.js";
import { readShellCutoffs, parseShellCutoffs } from "../src/lib/geomlBodies.js";
import { parseGPX } from "../src/lib/gpxGeojson.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

test("#5389 the reader takes decimals as written and nothing else", () => {
  for (const [s, v] of [["16", 16], ["-16.5", -16.5], ["+3", 3], [".5", 0.5], ["5.", 5], ["1e3", 1000], ["1.5E-2", 0.015], [" 7 ", 7], ["007", 7], [42, 42]]) assert.equal(decimal(s), v, String(s));
  for (const s of ["0x10", "0X1F", "0b11", "0o17", "Infinity", "-Infinity", "NaN", "", "  ", null, undefined, "1,5", "12abc", "1 2", "e3", ".", "+", "--1"]) assert.ok(Number.isNaN(decimal(s)), JSON.stringify(s));
});

test("#5389 the planned-hole boxes do not take 0x10 for 16", () => {
  assert.ok(Number.isNaN(typed("0x10")));
  const a = typedAngles("0x10", "-60");
  assert.ok(Number.isNaN(a.azimuth) && !a.azBlank, "typed, not blank, and not a number");
  assert.deepEqual(typedAngles("", "-90"), { azimuth: 0, dip: -90, azBlank: true });
});

test("#5389 a shell cut-off of 0x10 is named, not drawn", () => {
  assert.deepEqual(readShellCutoffs("0x10 0.5"), { cutoffs: [0.5], bad: ["0x10"], blank: false });
  assert.deepEqual(parseShellCutoffs("0x10, 1e1, 2"), [2, 10]);
});

test("#5389 a GPX point with a hexadecimal coordinate is skipped, its elevation left out", () => {
  const gpx = parseGPX('<gpx><wpt lat="0x10" lon="-130"></wpt><wpt lat="56" lon="-130"><ele>0x10</ele></wpt></gpx>');
  assert.equal(gpx.skipped, 1);
  assert.deepEqual(gpx.waypoints.map((p) => [p.lat, p.lon, p.ele]), [[56, -130, null]]);
});

test("#5389 a structure row with a hexadecimal dip or easting is skipped, not read", () => {
  const cols = { x: "x", y: "y", dip: "dip", dipDir: "dd" };
  const out = parseStructureRows([{ x: "100", y: "200", dip: "0x10", dd: "90" }, { x: "0x10", y: "200", dip: "30", dd: "90" }, { x: "100", y: "200", dip: "30 deg", dd: "90°" }], cols);
  assert.equal(out.rows.length, 1);
  assert.equal(out.skipped, 2);
});

// #5389, second commit — the reader of collars, surveys, intervals, block-model CSV and assay imports (layersImport num), and the base-station nT
const asBefore = (v) => { // num() as it read until this change
  if (v == null) return NaN;
  if (typeof v === "number") return NULL_SENTINELS.has(v) ? NaN : v;
  const s = String(v).trim();
  if (["", "na", "n/a", "nan", "null", "none", "-", "--", "nd"].includes(s.toLowerCase())) return NaN;
  const n = Number(s);
  return NULL_SENTINELS.has(n) ? NaN : n;
};

test("#5389 num() reads every other text exactly as before", () => {
  const table = ["1,234.5", "1,5", "<0.01", ">100", "12 m", "12m", "", " ", "\t", null, undefined, "NA", "n/a", "NaN", "-", "--", "nd", "none", "null", "BDL", "12.5", " 12.5 ", "-3", "+5", ".5", "5.", "007", "0", "-0", "0.0",
    "1e3", "1.5E-2", "1e999", "-999", "-999.25", "-9999", "-99999", "-998", "-1000", "1 000", "12%", "N45E", "3°", "abc", "0.x1", 0, -999, 42.5, NaN, true, [], ["7"]];
  for (const v of table) assert.ok(Object.is(num(v), asBefore(v)), `${JSON.stringify(v) ?? String(v)}: ${num(v)} was ${asBefore(v)}`);
});

test("#5389 num() takes hexadecimal, binary, octal and 'Infinity' for no number", () => {
  for (const s of ["0x10", " 0X1F ", "0b11", "0o17", "Infinity", "-Infinity", "+Infinity"]) assert.ok(Number.isNaN(num(s)), s);
});

test("#5389 a base-station row with a hexadecimal reading is not a reading", () => {
  const b = parseBaseStation("10:00:00 50000 99\n10:01:00 0xC350 99\n10:02:00 50020 99");
  assert.deepEqual([b.samples.map((s) => s.nT), b.unreadable], [[50000, 50020], 1]);
});
