// TASKS.csv #4648 — the gravity terrain correction on a terrain with missing nodes. The maths (gaps filled and their stations named,
// nodes outside the coverage left out, an empty terrain refused) is checked in python-sidecar/tests/test_pfields.py
// check_gravred_gaps_4648; this covers the app's side: the grid sent, the names listed and the warning shown.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { terrainGrid, stationList } from "../src/lib/gravityReduction.js";

const b64ToF32 = (b) => new Float32Array(Uint8Array.from(Buffer.from(b, "base64")).buffer);

test("missing nodes go to the engine as NaN, ground at 0 m as 0", () => {
  const g = terrainGrid({ bbox: [0, 0, 100, 100], gridW: 2, gridH: 2, elevations: [0, NaN, 100, 100] });
  const v = b64ToF32(g.values);
  assert.equal(v[0], 0);
  assert.ok(Number.isNaN(v[1]));
});

test("stations are named by their station, label, fid, else their number in the survey", () => {
  const rows = [{ station: "100N" }, { label: "G7" }, { label: "Line 12", fid: 40 }, { label: "Line 12" }];
  assert.equal(stationList(rows, [0, 1, 2, 3]), "100N, G7, fid 40, #4");
  assert.equal(stationList(rows, [3], () => 9), "#9");
  assert.equal(stationList(rows, [0, 1, 2, 3], undefined, 2), "100N, G7 +2");
});

test("the box leaves a station without a Bouguer value out of that survey and says what the terrain lacked outside the folded note", () => {
  const box = readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /vals\[i\] == null \? \[\]/);
  for (const k of ["No terrain, no Bouguer: {names}.", "{n} terrain gap node(s) filled.", "Fill adds over 0.1 mGal at: {names}."]) assert.ok(box.includes(`tr("${k}"`), k);
  assert.match(box, /\{msg\?\.warn && <div role="status"/);
});

test("the count of stations reduced leaves out those that got no value", () => {
  const box = readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  // free-air readings have nothing but the Bouguer value to gain; observed ones always get a free-air anomaly
  assert.match(box, /const reduced = input === "observed" \? withZ\.length : d\.bouguer\.filter\(\(v\) => v != null\)\.length;/);
  assert.match(box, /tr\("\{n\} station\(s\) reduced in \{s\} s\.", \{ n: reduced\.toLocaleString\(\)/);
});
