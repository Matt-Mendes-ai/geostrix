// TASKS.csv #4955 — a file without TURNOFF has no ramp-off of its own (not zero). Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { fileSystemGuess } from "../src/lib/temInvert.js";

const ramp = (header) => fileSystemGuess({ header, components: {} }).rampUs;
test("#4955 no, blank or unreadable TURNOFF is unknown", () => {
  for (const h of [{}, { TURNOFF: "" }, { TURNOFF: "n/a" }, { TURNOFF: "-1" }]) assert.equal(ramp(h), null);
});
test("#4955 a stated TURNOFF, zero included, is used", () => {
  assert.equal(ramp({ TURNOFF: "0.4" }), 400);
  assert.equal(ramp({ TURNOFF: "0" }), 0);
});
