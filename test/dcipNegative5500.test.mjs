// TASKS.csv #5500 — potential electrodes written the other way round, with a negative voltage, are the same reading: used when the file's voltage signs
// follow its electrode order. A negative voltage in a file that does not is left out and counted. Made-up readings of a 100 ohm.m ground.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDcipWhitespaceText, guessDcipColumns, parseDcipRows } from "../src/lib/dcip.js";
import { parseUbc2dObs } from "../src/lib/dcipElectrodes.js";

const g = (a, b, m, n) => { const inv = (p, q) => (p == null || q == null ? 0 : 1 / Math.abs(p - q)); return inv(a, m) - inv(b, m) - inv(a, n) + inv(b, n); };
const vp = (r) => (100 * g(...r) * 1000) / (2 * Math.PI); // mV at 1 A, the sign of the electrode order
const WENNER = [0, 30, 10, 20], SWAPPED = [0, 30, 20, 10], POLE = [0, null, 10, 20], POLE_SWAPPED = [0, null, 20, 10], DD = [0, 10, 20, 30] /* factor < 0 */, DD_SWAPPED = [0, 10, 30, 20];
const ALL = [WENNER, SWAPPED, POLE, POLE_SWAPPED, DD, DD_SWAPPED];
const file = (rows) => "I (A)\nA B M N Vp I\n" + rows.map(([r, v]) => `${r.map((x) => x ?? "*").join(" ")} ${v} 1`).join("\n") + "\n";
const read = (rows) => { const t = parseDcipWhitespaceText(file(rows)); return { t, p: parseDcipRows(t.rows, guessDcipColumns(t.headers)) }; };
const is100 = (rho) => { for (const v of rho) assert.ok(Math.abs(v - 100) < 1e-6, String(v)); };

test("#5500 signed voltages that follow the electrode order: every reading is used, poles and dipoles", () => {
  const { t, p } = read(ALL.map((r) => [r, vp(r)]));
  assert.equal(p.readings.length, 6);
  is100(p.rho);
  assert.doesNotMatch(t.note, /negative-voltage/);
});

test("#5500 all voltages positive: the sizes, as before", () => {
  const { p } = read(ALL.map((r) => [r, Math.abs(vp(r))]));
  assert.equal(p.readings.length, 6);
  is100(p.rho);
});

test("#5500 a negative voltage in a file that gives sizes is noise: left out and said, never flipped", () => {
  const { t, p } = read([...ALL.map((r) => [r, Math.abs(vp(r))]), [WENNER, -5]]);
  assert.equal(p.readings.length, 6);
  is100(p.rho);
  assert.match(t.note, /1 negative-voltage reading\(s\) left out/);
});

test("#5500 in a signed file the odd true negative is left out and said", () => {
  const rows = Array.from({ length: 30 }, (_, k) => [ALL[k % 6], vp(ALL[k % 6])]);
  const { t, p } = read([...rows, [WENNER, -5]]);
  assert.equal(p.readings.length, 30);
  is100(p.rho);
  assert.match(t.note, /1 negative-voltage reading\(s\) left out/);
});

test("#5500 the UBC-2D file of V/A values follows the same rule", () => {
  const obs = (rows) => parseUbc2dObs(["MIMDAS IP Data UBC 2D Format", "pole-dipole", ...rows.map((r) => `${r[0]} ${r[1] ?? r[0]} ${r[2]} ${r[3]} ${vp(r) / 1000} 0.001`)].join("\n"));
  const out = obs(ALL).lines[0];
  assert.equal(out.rows.length, 6);
  is100(out.rows.map((r) => r["Apparent resistivity"]));
});
