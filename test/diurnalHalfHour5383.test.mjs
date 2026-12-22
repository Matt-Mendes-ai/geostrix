// TASKS.csv #5383 (Codex audit 2, A2-008) — a part-hour UTC offset lost its minutes: "/UTC+05:30" read as +5 and "/UTC-03:30" as -3, so the base
// was read 30 or 45 minutes off and the result said the clocks were aligned. Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { gemHeaderInfo, parseBaseStation, diurnalCorrect } from "../src/lib/diurnal.js";

const off = (s) => gemHeaderInfo(`/Gem Systems GSM-19 synthetic\n/UTC${s}\n`).utcOffsetH;
const H = 3600;

test("#5383 hours and minutes are read, the sign on both", () => {
  for (const [text, h] of [["+05:30", 5.5], ["+0530", 5.5], ["+530", 5.5], ["+05:45", 5.75], ["-03:30", -3.5], ["-0330", -3.5], ["+9.5", 9.5], ["+9,5", 9.5], ["-00:30", -0.5]])
    assert.equal(off(text), h, text);
});

test("#5383 whole hours read as before", () => {
  for (const [text, h] of [["-07", -7], ["+01", 1], ["+1", 1], ["+00", 0], ["-00", 0], ["+12:00", 12], [" -07 GPS", -7], ["+01, set by GPS", 1]])
    assert.equal(off(text), h, text);
});

test("#5383 an offset that cannot be read is unknown, never part of it", () => {
  for (const text of ["+05:3", "+05:75", "+25", "+05:30:00", "+12345", "05:30", ""]) assert.equal(off(text), null, text);
});

const base = (utc) => parseBaseStation([`/UTC${utc}`, "05:00:00 50000", "05:30:00 50100", "06:00:00 50200"].join("\n"), { name: "B" });

test("#5383 a UTC rover is read against a +05:30 base half an hour later than before", () => {
  const b = base("+05:30"), res = diurnalCorrect([0], [51000], [b], { roverUtcOffsetH: 0, maxGapSec: H });
  assert.equal(res.corrected[0], 51000); // 00:00 UTC is 05:30 on the base: its median, so no change (05:00 gave +100)
  assert.equal(res.offsetsAligned, 1);
});

test("#5383 the same part-hour offset on both moves nothing, and a half hour over midnight is left out", () => {
  assert.equal(diurnalCorrect([5 * H], [51000], [base("+05:30")], { roverUtcOffsetH: 5.5, maxGapSec: H }).corrected[0], 51100);
  const res = diurnalCorrect([23.75 * H], [51000], [base("+05:45")], { roverUtcOffsetH: 0, maxGapSec: 1e9 });
  assert.equal(res.corrected[0], null); // 05:30 the next day, never read on this day's recording
  assert.equal(res.outside, 1);
});
