// TASKS.csv #4970 — a reading with no chargeability is left out of the IP fit: not 0, and not the end of the IP model
import test from "node:test";
import assert from "node:assert/strict";
import { parseElectrodeArrayText, buildArrayRequest } from "../src/lib/dcipArray.js";

const cols = ["C1_X", "C1_Y", "C1_Z", "P1_X", "P1_Y", "P1_Z", "Ra", "Mx", "Mx_error"];
const row = (x, mx) => [x, 1, 20, x + 20, 1, 20, 100, mx, 0.2];
const parse = (...mx) => parseElectrodeArrayText(["Calculated Mx Start-End Time (ms):200-1800", cols.join(","), ...mx.map((v, i) => row(10 * i, v).join(","))].join("\n"));
const req = (p) => buildArrayRequest(p, p.readings.map((_, i) => i), { core: 10, depth: 50, pct: 2, ipPct: 5, ipUnits: "mVV" });

for (const missing of ["", "*"]) {
  test(`#4970 a ${missing || "blank"} Mx is masked out, the others and a measured 0 stay`, () => {
    const r = req(parse(5, missing, 0));
    assert.deepEqual(r.ipUse, [true, false, true]);
    assert.deepEqual(r.chargeability, [3.125, 0, 0]);
    assert.deepEqual(r.ipUncertainty.floorPerReadingMvV, [0.125, null, 0.125]);
    assert.equal(r.rho.length, 3);
  });
}
test("#4970 no chargeability anywhere sends none", () => {
  const r = req(parse("", "*"));
  assert.equal(r.chargeability, undefined);
  assert.equal(r.ipUse, undefined);
});
