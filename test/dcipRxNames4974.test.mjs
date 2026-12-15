// TASKS.csv #4974 — two receiver lines of one transmitter keep two names, so neither replaces the other
import test from "node:test";
import assert from "node:assert/strict";
import { electrodeLines } from "../src/lib/dcipElectrodes.js";

const headers = ["Line", "C1E", "C1N", "C2E", "C2N", "P1E", "P1N", "P2E", "P2N", "Apparent resistivity"];
const rows = (line, rho) => [0, 25, 50, 75].map((d) => Object.fromEntries(headers.map((h, i) => [h, String([line, 500000 + d, 6000000, "", "", 500100 + d, 6000000, 500125 + d, 6000000, rho][i])])));
const names = (...keys) => electrodeLines(headers, keys.flatMap((k, i) => rows(k, 100 + i)), { lineCol: "Line", base: "f" }).lines.map((l) => l.name);

test("#4974 colliding transmitter numbers keep the receiver; unique ones stay short", () => {
  assert.deepEqual(names("Tx1Rx2", "Tx1Rx3"), ["f Tx1Rx2", "f Tx1Rx3"]);
  assert.deepEqual(names("Tx1Rx2", "Tx2Rx2"), ["f 1", "f 2"]);
  assert.deepEqual(names("Tx1Rx2", "1"), ["f Tx1Rx2", "f 1"]);
});
