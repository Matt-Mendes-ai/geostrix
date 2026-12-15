// TASKS.csv #5108 — a reading with a zero or non-finite geometric factor (a current electrode midway between M and N) is left out and counted;
// the others run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseElectrodeArrayText, selectArrayReadings, buildArrayRequest } from "../src/lib/dcipArray.js";

const head = "C1_E,C1_N,C1_Z,P1_E,P1_N,P1_Z,P2_E,P2_N,P2_Z,Ra";
const row = (c, m, n) => `${c},0,100,${m},0,100,${n},0,100,120`;

test("#5108 the zero-factor reading is left out, the rest go in", () => {
  const p = parseElectrodeArrayText([head, row(150, 100, 200), row(0, 100, 200)].join("\n"));
  const s = selectArrayReadings(p);
  assert.deepEqual(s.idx, [1]);
  assert.equal(s.leftNoFactor, 1);
  const q = buildArrayRequest(p, s.idx, { core: 25, depth: 100 });
  assert.ok(q.geometricFactorPerReading.every((g) => Number.isFinite(g) && g !== 0));
  assert.equal(selectArrayReadings({ ...p, g: [0, NaN] }).idx.length, 0);
  assert.match(readFileSync(new URL("../src/components/Dcip3dArrayPanel.jsx", import.meta.url), "utf8"), /sel\.leftNoFactor > 0 &&/);
});
