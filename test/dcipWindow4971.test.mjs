// TASKS.csv #4971 — a chargeability window that is reversed or empty converts nothing
import test from "node:test";
import assert from "node:assert/strict";
import { parseElectrodeArrayText, buildArrayRequest } from "../src/lib/dcipArray.js";

const parse = (window) => parseElectrodeArrayText([`Calculated Mx Start-End Time (ms):${window}`, "C1_X,C1_Y,C1_Z,P1_X,P1_Y,P1_Z,Ra,Mx", "0,1,20,20,1,20,100,5"].join("\n"));
const req = (p, ipUnits) => buildArrayRequest(p, [0], { core: 10, depth: 50, pct: 2, ipPct: 5, ipUnits });

test("#4971 an ordered window converts, a reversed or zero one is refused", () => {
  assert.deepEqual(req(parse("200-1800"), "mVV").chargeability, [3.125]);
  for (const w of ["1800-200", "200-200", "...-1800"]) {
    const p = parse(w);
    assert.equal(p.mxWindowMs, null, w);
    assert.throws(() => req(p, "mVV"), /window/, w);
    assert.deepEqual(req(p, "ms").chargeability, [5], w);
  }
});
