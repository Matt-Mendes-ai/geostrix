// TASKS.csv #4973 — a line saved again with other readings keeps none of the old errors or inverted section
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { savedLineToFile, parseDcipRows } from "../src/lib/dcip.js";
import { mergeSavedLine, sameReadings } from "../src/lib/dcipBind.js";

const old = { id: "a", name: "L1", readings: [[0, 10, 20, 30], [10, 20, 30, 40]], rho: [10, 11], ip: [1, 2], ipKind: "chargeability", err: [50, 50], poleSide: "low",
  line: { x0: "1" }, section: { result: { predicted: [10, 11] } } };
const full = (patch) => ({ name: "L1", readings: old.readings, rho: old.rho, ip: old.ip, ipKind: "chargeability", line: old.line, ...patch });

test("#4973 other readings, same count or fewer, drop errors, pole side and section", () => {
  for (const patch of [{ rho: [100, 110] }, { readings: old.readings.slice(0, 1), rho: [100], ip: [1] }, { ip: null }]) {
    const m = mergeSavedLine(old, full(patch));
    assert.equal(m.id, "a");
    for (const k of ["err", "poleSide", "section"]) assert.equal(m[k], undefined, `${k} after ${JSON.stringify(patch)}`);
    assert.deepEqual(m.rho, patch.rho || old.rho);
  }
});
test("#4973 the same data, or a partial update, keeps them; new ones given win", () => {
  assert.deepEqual(mergeSavedLine(old, full({ err: old.err })).section, old.section);
  assert.deepEqual(mergeSavedLine(old, { name: "L1", line: { x0: "2" } }).err, old.err);
  const flip = mergeSavedLine(old, { name: "L1", poleSide: "high", readings: [[30, 20, 10, 0]], section: null });
  assert.deepEqual([flip.err, flip.poleSide, flip.section], [old.err, "high", null]);
  assert.deepEqual(mergeSavedLine(old, full({ rho: [1, 2], section: { n: 1 } })).section, { n: 1 });
});
test("#4973 a reloaded line saved again reads as the same data", () => {
  const e = { ...old, readings: [[0, null, 20, 30]], rho: [10], ip: [null], err: [null] };
  const { file, mapping } = savedLineToFile(e);
  const p = parseDcipRows(file.rows, mapping);
  assert.deepEqual(mergeSavedLine(e, full({ readings: p.readings, rho: p.rho, ip: p.ip, err: p.err })).section, old.section);
});
test("#4973 the store saves lines through mergeSavedLine", () => {
  assert.match(readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8"), /mergeSavedLine\(p\[i\], entry\)/);
});
test("#4973 the panel drops the result on screen when the file read holds other readings", () => {
  const obs = { readings: old.readings, rho: old.rho, ip: old.ip };
  assert.equal(sameReadings(obs, full({})), true);
  assert.equal(sameReadings(obs, full({ rho: [100, 110] })), false);
  assert.equal(sameReadings({ ...obs, ip: null }, full({ ip: [null, null] })), true);
  assert.match(readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8"), /l\?\.name === keptName && !l\.imported && !sameReadings\(l\.obs, p\) \? null : l/);
});
