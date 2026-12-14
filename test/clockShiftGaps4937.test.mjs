// TASKS.csv #4937 (Codex audit 29, GS-289) — the clock-shift suggestion counted a rover time as covered whenever it fell between a base's first and
// last reading, gaps included: a 09:10 reading against base readings at 10:00, 10:01, 11:00 and 11:01 was offered +1 h ("1 of 1"), but at 10:10
// the correction gives nothing, the readings around it being 59 minutes apart. Shifts are now scored on the times the correction can use (the
// same interpolation and gap limit); a shift that only lands in gaps is not offered. Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { parseBaseStation, suggestClockShift, diurnalCorrect } from "../src/lib/diurnal.js";

const H = 3600;
const gappy = parseBaseStation(["10:00:00 50000", "10:01:00 50020", "11:00:00 50040", "11:01:00 50060"].join("\n"), { name: "Gappy" });
const steady = parseBaseStation(Array.from({ length: 121 }, (_, i) => `${String(10 + Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00 ${50000 + i}`).join("\n"), { name: "Steady" });

test("an isolated gap is not coverage: no shift is offered for a time that lands only in it", () => {
  assert.equal(diurnalCorrect([10 * H + 600], [51000], [gappy]).used, 0); // what the shift would give
  assert.equal(suggestClockShift([9 * H + 600], [gappy]), null);
});

test("a shift onto usable readings is still offered (the control), and an overlapping base without the gap covers it", () => {
  assert.deepEqual(suggestClockShift([9 * H + 30], [gappy]), { hours: 1, covered: 1, of: 1 }); // 10:00:30, between 10:00 and 10:01
  assert.deepEqual(suggestClockShift([9 * H + 600], [gappy, steady]), { hours: 1, covered: 1, of: 1 });
});
