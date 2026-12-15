// TASKS.csv #4968 — blank electrode coordinates are missing, not 0: no electrode appears at 0, 0, 0
import test from "node:test";
import assert from "node:assert/strict";
import { parseElectrodeArrayText, halfSpaceFactor } from "../src/lib/dcipArray.js";

const cols = ["C1_X", "C1_Y", "C1_Z", "C2_X", "C2_Y", "C2_Z", "P1_X", "P1_Y", "P1_Z", "P2_X", "P2_Y", "P2_Z", "Ra", "Mx"];
const row = [10, 1, 20, "", "", "", 30, 1, 20, 40, 1, 20, 100, ""];

for (const [name, sep] of [["comma", ","], ["tab", "\t"]]) {
  test(`#4968 ${name}-separated: a blank C2 is a pole, a blank C1 value drops the row`, () => {
    const bad = [...row]; bad[0] = "";
    const p = parseElectrodeArrayText([cols.join(sep), row.join(sep), bad.join(sep)].join("\n"));
    assert.ok(p.ok, p.reason);
    assert.equal(p.n, 1);
    assert.deepEqual(p.readings[0].slice(3, 6), [null, null, null]);
    assert.equal(p.electrodes, 3); // A, M, N
    assert.ok(Math.abs(p.g[0] - halfSpaceFactor([10, 1, 20], null, [30, 1, 20], [40, 1, 20])) < 1e-12);
    assert.equal(p.mx, null); // a blank Mx is no reading, not 0 mV/V
  });
}
test("#4968 a measured zero and an electrode at x = 0 are kept", () => {
  const p = parseElectrodeArrayText([cols.join(","), "0,0,0,,,,30,1,20,40,1,20,100,0"].join("\n"));
  assert.deepEqual(p.readings[0].slice(0, 3), [0, 0, 0]);
  assert.deepEqual(p.mx, [0]);
});
