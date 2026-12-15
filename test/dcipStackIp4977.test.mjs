// TASKS.csv #4977 — a repeat left out for its resistivity does not feed the stacked chargeability either
import test from "node:test";
import assert from "node:assert/strict";
import { electrodeLines } from "../src/lib/dcipElectrodes.js";

const headers = ["C1E", "C1N", "P1E", "P1N", "P2E", "P2N", "Apparent resistivity", "Chargeability"];
const rows = (...pairs) => [0, 25, 50].flatMap((d) => pairs.map(([rho, ip]) => Object.fromEntries(headers.map((h, i) => [h, String([500000 + d, 6000000, 500100 + d, 6000000, 500125 + d, 6000000, rho, ip][i])]))));
const stacked = (...pairs) => electrodeLines(headers, rows(...pairs), { base: "f" }).lines[0].rows.map((r) => [r["Apparent resistivity"], r.Chargeability]);

test("#4977 negative, missing and flagged repeats leave the chargeability alone", () => {
  for (const bad of [[-10, 98], ["", 98], ["*", 98], [0, 98]]) assert.deepEqual(stacked([100, 2], bad), Array(3).fill([100, 2]), String(bad[0]));
});
test("#4977 good repeats are averaged, a measured 0 included", () => {
  assert.deepEqual(stacked([100, 0], [200, 4]), Array(3).fill([150, 2]));
});
