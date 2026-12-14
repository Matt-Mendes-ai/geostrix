// TASKS.csv #4637 (audit GS-17) — the CRS dialog's place box read "-12 N -34 E" as 12 S 34 W: S / W forced a minus, N / E kept whatever sign
// was typed. A minus sign with N or E contradicts itself: refused, with a short message; everything that was fine stays as it was.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseLatLon, latLonProblem } from "../src/lib/projectCrs.js";

test("a minus sign with N or E is refused, and the reason is given", () => {
  for (const s of ["-12 N -34 E", "-12 N 34 E", "12 N -34 E", "-12N, 34W", "12 S -34 E", "-0.5 N 10 E"]) {
    assert.equal(parseLatLon(s), null, s);
    assert.equal(latLonProblem(s), "sign", s);
  }
});

test("what was fine stays as it was", () => {
  assert.deepEqual(parseLatLon("-12, -34"), { lat: -12, lon: -34 }); // signed decimals
  assert.deepEqual(parseLatLon("12 S 34 W"), { lat: -12, lon: -34 }); // unsigned letters
  assert.deepEqual(parseLatLon("-12 S -34 W"), { lat: -12, lon: -34 }); // a redundant matching sign
  assert.deepEqual(parseLatLon("-12 S 34 E"), { lat: -12, lon: 34 });
  assert.deepEqual(parseLatLon("12 N 34 E"), { lat: 12, lon: 34 });
  assert.deepEqual(parseLatLon("12,5 S 34,25 W"), { lat: -12.5, lon: -34.25 }); // decimal commas
  assert.deepEqual(parseLatLon("12.5°N, 34.5°W"), { lat: 12.5, lon: -34.5 });
  for (const s of ["-12, -34", "12 S 34 W", "-12 S -34 W", "Horsefly", "", "95, 10"]) assert.equal(latLonProblem(s), null, s);
  assert.equal(parseLatLon("Horsefly"), null);
});

test("the CRS dialog shows the reason instead of the general hint", () => {
  const src = fs.readFileSync(new URL("../src/components/ProjectCrsModal.jsx", import.meta.url), "utf8");
  assert.match(src, /latLonProblem\(where\) === "sign" \? tr\("A minus sign cannot go with N or E\."\)/);
});
