// TASKS.csv #4946 — gate times are converted from seconds once, at the file. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { gateTimesFromText, typedGateTimes } from "../src/lib/temLines.js";

test("#4946 short gate times read from a file in seconds survive the millisecond field", () => {
  const ms = gateTimesFromText("/ GATE TIMES (s): 1e-5 2e-5 3e-5 4e-5", 4);
  assert.deepEqual(ms, [0.01, 0.02, 0.03, 0.04]);
  assert.deepEqual(typedGateTimes(ms.join(" ")), ms);
});
test("#4946 a value typed below 0.1 is milliseconds", () => {
  assert.deepEqual(typedGateTimes("0.005, 0.01 0.02;0.04"), [0.005, 0.01, 0.02, 0.04]);
});
