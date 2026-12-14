// TASKS.csv #4929 (Codex audit 29, GS-281) — the diurnal correction matched rover and base clock times as they were written, so a rover logging
// UTC+1 against a base logging UTC read the base an hour late: at 11:00 (10:00 UTC) a 51,000 nT reading became 50,990 instead of 51,030, and,
// both times being covered, no clock shift was suggested. When both files state their UTC offset ("/UTC+01"), the rover's time is read on each
// base's clock; when only one states it, the result says so. Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBaseStation, diurnalCorrect, suggestClockShift } from "../src/lib/diurnal.js";

const baseText = (utc) => [
  "/Gem Systems GSM-19 synthetic", "/ID 1 file 01synth.b 01 VI 25", ...(utc == null ? [] : [`/UTC${utc}`]),
  "10:00:00.0 50000.00 99", "10:01:00.0 50020.00 99", "11:00:00.0 50040.00 99", "11:01:00.0 50060.00 99",
].join("\n");
const H = 3600;

test("a rover on UTC+1 is read against a UTC base at its UTC time", () => {
  const base = parseBaseStation(baseText("+00"), { name: "Base1" });
  assert.equal(base.utcOffsetH, 0);
  const res = diurnalCorrect([11 * H], [51000], [base], { roverUtcOffsetH: 1 });
  assert.equal(res.corrected[0], 51030); // base 50,000 at 10:00 UTC, median 50,030: +30
  assert.equal(res.offsetsAligned, 1);
  assert.equal(res.offsetsUnknown, 0);
});

test("the same offset on both, or none stated: nothing moves (the control)", () => {
  const same = diurnalCorrect([11 * H], [51000], [parseBaseStation(baseText("+01"), { name: "B" })], { roverUtcOffsetH: 1 });
  assert.equal(same.corrected[0], 50990);
  const none = diurnalCorrect([11 * H], [51000], [parseBaseStation(baseText(null), { name: "B" })]);
  assert.equal(none.corrected[0], 50990);
  assert.equal(none.offsetsAligned, 0);
  assert.equal(none.offsetsUnknown, 0);
});

test("only one file states its offset: corrected as written, and said", () => {
  const res = diurnalCorrect([11 * H], [51000], [parseBaseStation(baseText(null), { name: "B" })], { roverUtcOffsetH: 1 });
  assert.equal(res.corrected[0], 50990);
  assert.equal(res.offsetsUnknown, 1);
});

test("a manual shift is added once, on top of the stated offsets; the suggestion is made on the aligned clocks", () => {
  const base = parseBaseStation(baseText("+00"), { name: "B" });
  // aligned already (10:00 UTC): the manual -1 h is added to it, 09:00, outside the recording
  assert.equal(diurnalCorrect([11 * H], [51000], [base], { roverUtcOffsetH: 1, timeShiftSec: -H }).used, 0);
  // 12:00 UTC+1 is 11:00 UTC, covered: no shift to suggest; 13:00 UTC+1 is outside until shifted back an hour
  assert.equal(suggestClockShift([12 * H], [base], 1), null);
  assert.deepEqual(suggestClockShift([13 * H + 30], [base], 1), { hours: -1, covered: 1, of: 1 });
});

test("a time moved across midnight is left out, never matched to the same clock time of the wrong day", () => {
  const base = parseBaseStation(["/UTC+00", "00:00:00 50000", "00:20:00 50010", "23:20:00 50020", "23:59:00 50030"].join("\n"), { name: "B" });
  const res = diurnalCorrect([0.5 * H, 23.5 * H], [51000, 51000], [base], { roverUtcOffsetH: 1, maxGapSec: 1e9 });
  // 00:30 UTC+1 is 23:30 the day before; 23:30 UTC+1 is 22:30 UTC, inside the day's recording
  assert.equal(res.corrected[0], null);
  assert.equal(res.outside, 1);
  assert.notEqual(res.corrected[1], null);
});

test("wired: the batch import and the column picker pass the rover's stated offset", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /correctBatchRows\([^;]*roverUtcOffsetH: hdr\.utcOffsetH/); // through lib/batchDiurnal.js since #4930
  const box = readFileSync(new URL("../src/components/DiurnalCorrectionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /roverUtcOffsetH: roverOffH/);
  assert.match(box, /suggestClockShift\(times, nextBases, roverOffH\)/);
});
