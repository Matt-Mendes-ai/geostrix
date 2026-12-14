// TASKS.csv #4947 — one TEM moment never takes another's gate schedule. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { gateTimesFromText, switchGateGroup } from "../src/lib/temLines.js";

const HEAD = { "GATE TIMES CHANNEL 1": "1e-5 2e-5 3e-5 4e-5" };
test("#4947 a channel without its own numbered schedule borrows no other's (header)", () => {
  assert.equal(gateTimesFromText("", 4, HEAD, 2), null);
  assert.deepEqual(gateTimesFromText("", 4, HEAD, 1), [0.01, 0.02, 0.03, 0.04]);
});
test("#4947 nor from a comment line that names another channel", () => {
  const text = "/ GATE TIMES CHANNEL 1: 1e-5 2e-5 3e-5 4e-5\n1,2,3";
  assert.equal(gateTimesFromText(text, 4, null, 2), null);
  assert.deepEqual(gateTimesFromText(text, 4, null, 1), [0.01, 0.02, 0.03, 0.04]);
});
test("#4947 reordered headers and a shared schedule still read", () => {
  const two = { "GATE TIMES CHANNEL 2": "1e-3 2e-3 3e-3 4e-3", ...HEAD };
  assert.deepEqual(gateTimesFromText("", 4, two, 2), [1, 2, 3, 4]);
  assert.deepEqual(gateTimesFromText("", 4, { "GATE TIMES": "1e-5 2e-5 3e-5 4e-5" }, 2), [0.01, 0.02, 0.03, 0.04]);
});
test("#4947 switching channel sets keeps each set's typed times, and never shows another's", () => {
  const data = { groups: [{ prefix: "LM" }, { prefix: "HM" }], gateTimes: (g) => (g.prefix === "LM" ? [0.01, 0.02] : null) };
  let st = { g: 0, timesText: "0.011 0.022" };
  st = switchGateGroup(st, data, 1);
  assert.equal(st.timesText, "");
  st = switchGateGroup({ ...st, timesText: "1 2" }, data, 0);
  assert.equal(st.timesText, "0.011 0.022");
  assert.equal(switchGateGroup(st, data, 1).timesText, "1 2");
});
