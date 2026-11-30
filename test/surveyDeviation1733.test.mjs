// TASKS.csv #1733 — the lift and drift of the project's own surveyed holes, offered to the Target panel
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { surveyDeviation } from "../src/lib/surveyDeviation.js";

test("Copley's COP-23-0001: 129.2 -> 130.6 deg and 45.16 -> 43.78 deg over 280 m is about +0.5 /100 m each", () => {
  const r = surveyDeviation([{ hole_id: "C1", depth: 0, azimuth: 129.2, dip: 45.16 }, { hole_id: "C1", depth: 140, azimuth: 130, dip: 44.5 }, { hole_id: "C1", depth: 280, azimuth: 130.6, dip: 43.78 }]);
  assert.equal(r.holes, 1);
  assert.ok(Math.abs(r.lift - 1.38 / 2.8) < 1e-9 && Math.abs(r.drift - 1.4 / 2.8) < 1e-9, JSON.stringify(r));
});

test("the median over holes, a turn across north, and what is left out", () => {
  const rows = [
    { hole_id: "A", depth: 0, azimuth: 359, dip: 60 }, { hole_id: "A", depth: 100, azimuth: 1, dip: 58 }, // +2 /100 m both ways round north
    { hole_id: "B", depth: 0, azimuth: 90, dip: 60 }, { hole_id: "B", depth: 200, azimuth: 88, dip: 62 }, // -1 / -1
    { hole_id: "C", depth: 0, azimuth: 10, dip: 50 }, { hole_id: "C", depth: 100, azimuth: 13, dip: 49 }, // +3 / +1
    { hole_id: "V", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "V", depth: 100, azimuth: 40, dip: 88 }, // vertical: left out
    { hole_id: "S", depth: 0, azimuth: 0, dip: 60 }, { hole_id: "S", depth: 10, azimuth: 30, dip: 50 }, // 10 m only: left out
    { hole_id: "U", depth: 0, azimuth: 0, dip: -30 }, { hole_id: "U", depth: 100, azimuth: 0, dip: -28 }, // an uphole flattening: +2 lift
  ];
  const r = surveyDeviation(rows);
  assert.equal(r.holes, 4);
  assert.ok(Math.abs(r.drift - 1) < 1e-9 && Math.abs(r.lift - 1.5) < 1e-9, JSON.stringify(r)); // drifts 2, -1, 3, 0 -> 1; lifts 2, -1, 1, 2 -> 1.5
  assert.equal(surveyDeviation([]), null);
  assert.equal(surveyDeviation([{ hole_id: "A", depth: 0, azimuth: 0, dip: 60 }]), null);
});

test("the Target panel offers it with one click", () => {
  const p = fs.readFileSync("src/components/PlannedHoleTargeting.jsx", "utf8");
  assert.match(p, /const ownDev = useMemo\(\(\) => surveyDeviation\(survey, \{ collars \}\), \[survey, collars\]\);/);
  assert.match(p, /onUpdate\(hole\.id, \{ lift: \+ownDev\.lift\.toFixed\(2\), drift: \+ownDev\.drift\.toFixed\(2\) \}\)/);
});

// TASKS.csv #4284 (Kendal review) — the row at 0 m that is the collar table's own attitude is the set-up, not a measurement (synthetic holes)
test("#4284 the set-up row at 0 m (the collar's attitude) is not a station: a hole needs two real ones, and the span is returned", () => {
  const collars = [{ hole_id: "K1", azimuth: 270, dip: -60 }, { hole_id: "K2", azimuth: 100, dip: -55 }, { hole_id: "K3", azimuth: 0, dip: -50 }];
  const rows = [
    { hole_id: "K1", depth: 0, azimuth: 270, dip: 60 }, { hole_id: "K1", depth: 230, azimuth: 285.1, dip: 59 }, { hole_id: "K1", depth: 480, azimuth: 286, dip: 57 }, // the 15 deg step 270 -> 285.1 is not a drift
    { hole_id: "K2", depth: 0, azimuth: 100, dip: 55 }, { hole_id: "K2", depth: 495, azimuth: 101, dip: 52 },                                             // ONE real station: not counted
    { hole_id: "K3", depth: 40, azimuth: 0, dip: 50 }, { hole_id: "K3", depth: 340, azimuth: 3, dip: 47 },                                               // two stations, none at 0 m
  ];
  const withCollars = surveyDeviation(rows, { collars });
  assert.equal(withCollars.holes, 2, "K2 has one real station");
  assert.deepEqual([withCollars.spanMin, withCollars.spanMax], [250, 300]);
  // K1 on its real stations: drift (286 - 285.1) / 250 * 100 = 0.36, lift (59 - 57) / 250 * 100 = 0.8; K3: drift 1, lift 1; the median of two is their mean
  assert.ok(Math.abs(withCollars.drift - (0.36 + 1) / 2) < 1e-9 && Math.abs(withCollars.lift - (0.8 + 1) / 2) < 1e-9, JSON.stringify(withCollars));
  // without the collars the 0 m rows are stations, as before: the 15 deg step is a drift of 3.1 / 100 m for K1 and K2 is counted
  const legacy = surveyDeviation(rows);
  assert.equal(legacy.holes, 3);
  assert.ok(legacy.drift > withCollars.drift);
  // a real station at 0 m that is NOT the collar's attitude (a gyro run from the collar) stays
  const gyro = surveyDeviation([{ hole_id: "G", depth: 0, azimuth: 129.2, dip: 45.16 }, { hole_id: "G", depth: 280, azimuth: 130.6, dip: 43.78 }], { collars: [{ hole_id: "G", azimuth: 131, dip: -45 }] });
  assert.equal(gyro.holes, 1);
});
