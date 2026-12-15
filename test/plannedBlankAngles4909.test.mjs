// TASKS.csv #4909 (Codex audit 27, GS-261) — blank Az / Dip made a 0° hole, and a cell of spaces read as easting 0
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { typedAngles, plannedHolesFromRows } from "../src/lib/plannedImport.js";

test("blank is not zero; a vertical hole needs no azimuth", () => {
  assert.ok(Number.isNaN(typedAngles("", "").azimuth) && Number.isNaN(typedAngles("", "").dip));
  assert.ok(Number.isNaN(typedAngles("", -60).azimuth) && Number.isNaN(typedAngles("  ", -60).azimuth));
  assert.deepEqual(typedAngles("", -90), { azimuth: 0, dip: -90, azBlank: true });
  assert.deepEqual(typedAngles(0, 0), { azimuth: 0, dip: 0, azBlank: false });
});

test("a cell of spaces is a missing value, a typed 0 is zero", () => {
  const row = { x: 1, y: 2, z: 3, azimuth: 0, dip: -60, length: 100 };
  const headers = Object.keys(row);
  assert.equal(plannedHolesFromRows([{ ...row, x: 0 }], headers).holes.length, 1);
  const r = plannedHolesFromRows([{ ...row, x: "  " }, { ...row, azimuth: "  " }], headers);
  assert.deepEqual([r.holes.length, r.skipped.map((s) => s.why)], [0, ["x", "azimuth"]]);
});

test("the form asks for what is blank", () => {
  const p = fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8");
  assert.match(p, /const ang = typedAngles\(draft\.azimuth, draft\.dip\)/);
  assert.match(p, /const canAdd = \[draft\.x, draft\.y, draft\.z, ang\.azimuth, ang\.dip\]\.every\(\(v\) => Number\.isFinite\(typed\(v\)\)\)/);
  assert.match(p, /azRef !== "grid" && !ang\.azBlank \? \{ azimuthEntered/);
  assert.match(p, /title: canAdd \? undefined : tr\("\+ Add hole needs E, N, Elev, Az, Dip and a length above 0\."\)/, "the disabled button names the angles too");
});
