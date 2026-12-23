// TASKS.csv #5403 — one reading whose potential electrode sits on a current electrode has no geometric factor. It is left
// out of the run, 2D and 3D, and counted; the engine refused the whole run.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noGeometricFactor, leaveOutNoFactor, spreadResult, ipRequest, dataFitRows } from "../src/lib/dcip.js";
import { outsideDataRange, conductiveHotStops } from "../src/lib/inversion.js";
import { lineIn3d, build3dRequest } from "../src/lib/dcip3d.js";

test("#5403: which readings have no geometric factor", () => {
  assert.equal(noGeometricFactor([3400, 3300, 3300, 3200]), true); // M on B
  assert.equal(noGeometricFactor([100, null, 100, 200]), true); // M on A, pole-dipole
  assert.equal(noGeometricFactor([0, null, 100, -100]), true); // M and N the same distance from a single pole: K is infinite
  assert.equal(noGeometricFactor([0, 100, 200, 300]), false);
  assert.equal(noGeometricFactor([0, null, 100, 200]), false);
  assert.equal(noGeometricFactor([0, null, 100, null]), false);
});

const bad = [3400, 3300, 3300, 3200];
const readings = [[0, 100, 200, 300], bad, [100, 200, 300, 400]];

test("#5403: the rest of the line keeps its values in step, and the result lines up with every reading again", () => {
  const cut = leaveOutNoFactor({ readings, rho: [1, 2, 3], ip: [4, 5, 6], err: null });
  assert.equal(cut.left, 1);
  assert.deepEqual(cut.keep, [0, 2]);
  assert.deepEqual(cut.readings, [readings[0], readings[2]]);
  assert.deepEqual(cut.rho, [1, 3]);
  assert.deepEqual(cut.ip, [4, 6]);
  assert.equal(cut.err, null);
  const full = spreadResult({ phi_d: 2, predicted: [10, 30], standardDeviation: [1, 3], ip: { predicted: [40, 60], standardDeviation: [4, 6] } }, cut.keep, 3);
  assert.deepEqual(full.predicted, [10, null, 30]);
  assert.deepEqual(full.standardDeviation, [1, null, 3]);
  assert.deepEqual(full.ip.predicted, [40, null, 60]);
  assert.deepEqual(full.ip.standardDeviation, [4, null, 6]);
  assert.equal(full.phi_d, 2);
  const none = leaveOutNoFactor({ readings: [readings[0]], rho: [1], ip: null, err: null });
  assert.equal(none.left, 0);
});

test("#5403: a 3D run leaves the reading out of its line and counts it", () => {
  const entry = { line: { x0: 0, y0: 0, x1: 3400, y1: 0, ground: 100 }, readings, rho: [1, 2, 3], ip: [4, 5, 6], err: [7, 8, 9], opts: { errKind: "rhoPct" } };
  const line = lineIn3d(entry);
  assert.equal(line.ok, true);
  assert.equal(line.left, 1);
  assert.equal(line.readings.length, 2);
  assert.deepEqual(line.rho, [1, 3]);
  const req = build3dRequest([line], null, { core: 100, depth: 300, pct: 5, floor: 1, ipPct: 5, ipFloor: 0.5 });
  assert.deepEqual(req.chain, [readings[0], readings[2]]);
  assert.deepEqual(req.chargeability, [4, 6]);
  assert.deepEqual(req.uncertainty.floorPerReadingPercent, [7, 9]);
  assert.equal(entry.readings.length, 3); // the saved line is untouched
});

test("#5403: the chargeability sent stays in step, and the reading left out does not widen the data's range", () => {
  const line = { readings, rho: [100, 100000, 200], ip: [4, 5, null] };
  const cut = leaveOutNoFactor(line);
  assert.deepEqual(ipRequest(cut.ip), { chargeability: [4, 0], ipUse: [true, false] }); // #2704
  const model = [150, 5000];
  assert.equal(outsideDataRange(model, line.rho).above, 0); // the unused reading would hide the far-off cell
  assert.equal(outsideDataRange(model, cut.rho).above, 1);
});

test("#5403 the data-fit plot takes no observed value from a reading the run left out", () => {
  const readings = [[3400, 3300, 3200, 3100], [3400, 3300, 3300, 3200]]; // the second: M on B
  const rows = dataFitRows(readings, [100, 90000], [110, null], [10, null]);
  assert.deepEqual(rows.map((r) => r.obs), [100, null]);
  assert.deepEqual(rows.map((r) => r.r), [-1, null]);
});

// the ramp is the spectrum reversed (#5396): its ends are what the captions must name
test("#5403 resistivity captions name the ramp's own ends: red conductive, blue resistive", () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const stops = conductiveHotStops(10, 1000);
  const colour = (s) => (typeof s.color === "string" ? s.color : s.colour);
  const [lr, , lb] = rgb(colour(stops[0])), [hr, , hb] = rgb(colour(stops.at(-1)));
  assert.ok(lr > lb && hb > hr, `${colour(stops[0])} to ${colour(stops.at(-1))}`);
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("components/DcipPanel.jsx"), /\(log: red conductive → blue resistive;/);
  assert.match(read("lib/dcipSectionImage.js"), /log scale\) — red = conductive/);
});
