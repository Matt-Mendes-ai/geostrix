// TASKS.csv #4979 — every chargeability deleted: the resistivity run still goes, without IP
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseElectrodeArrayText, buildArrayRequest } from "../src/lib/dcipArray.js";

const cols = "C1_X,C1_Y,C1_Z,P1_X,P1_Y,P1_Z,Ra,Mx,Mx_deleted";
const p = parseElectrodeArrayText([cols, "0,1,20,20,1,20,100,5,1", "10,1,20,30,1,20,100,6,1", "20,1,20,40,1,20,100,7,0"].join("\n"));
const req = (idx, honourIpDeleted = true) => buildArrayRequest(p, idx, { core: 10, depth: 50, pct: 2, ipPct: 5, honourIpDeleted });

test("#4979 no usable chargeability left (as after thinning) sends a resistivity run only", () => {
  const r = req([0, 1]);
  for (const k of ["chargeability", "ipUse", "ipUncertainty"]) assert.equal(r[k], undefined, k);
  assert.equal(r.rho.length, 2);
  assert.deepEqual(req([0, 1, 2]).ipUse, [false, false, true]);
  assert.deepEqual(req([0, 1], false).chargeability, [5, 6]);
});
test("#4979 the panel asks for no IP uncertainty then", () => {
  const src = readFileSync(new URL("../src/components/Dcip3dArrayPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /o\.useIp && ipCount > 0 && !\(num\(o\.ipPct\)/);
});
