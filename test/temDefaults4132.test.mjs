// TASKS.csv #4132 — TEM 1D inversion defaults from the file. A Maxwell ground B-field file (UNITS pT/A, BFIELD:YES, CONFIG:INLOOP, its loop's
// TXAREA, TURNOFF, ONTIME and BFREQ) was inverted as an airborne dB/dt survey: 30 m up, the airborne high moment's waveform (40 us ramp-off),
// the readings as pV/(A·m⁴). fileSystemGuess reads the system from the header; buildTemRequest reads a B-field unit per amp as B, divided by
// the loop's moment per amp, keeping only gates after the turn-off. The engine's side is python-sidecar/tests/test_tem1d.py
// check_bfield_4132. Synthetic file only.
import test from "node:test";
import assert from "node:assert/strict";
import { readTemText } from "../src/lib/temLines.js";
import { fileSystemGuess, buildTemRequest, isBUnit } from "../src/lib/temInvert.js";

const GATES = [0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4];
function maxwellText({ units = "pT/A", bfield = "YES", loop = false } = {}) {
  const head = [
    "TEM File Created by MAXWELL",
    ...(loop ? ["LV1X:499900.000 LV1Y:5999900.000 LV2X:500300.000 LV2Y:5999900.000 LV3X:500300.000 LV3Y:6000100.000 LV4X:499900.000 LV4Y:6000100.000 &"] : []), // #4140: a 400 x 200 m loop
    "LINE:100 DATATYPE:TEM CONFIG:INLOOP BFREQ:5.000 TXAREA:10000.000 LSIDE:100.000 LSIDEACROSS:100.000 OFFTIME:50.000 &",
    `ONTIME:50.000 DUTYCYCLE:50.000 TURNON:0.000 TURNOFF:0.250 TXTURNS:2.000 BFIELD:${bfield} RXDIPOLE:YES TXDIPOLE:NO &`,
    "PROSPECT:Example COMMENT1: ",
    `/TIMES(ms)=${GATES.join(",")}`,
    ["EAST", "NORTH", "LEVEL", "ELEV", "STATION", "COMPONENT", "UNITS", "CURRENT", ...GATES.map((_, k) => `CH${k + 1}`)].join("  "),
  ];
  const rows = [];
  for (let s = 0; s < 6; s++) for (const c of ["Z", "X", "Y"]) rows.push([500000 + 50 * s, 6000000, 0, 0, 1000 + 50 * s, c, units, 20, ...GATES.map((t) => ((c === "Z" ? 3000 : 200) * Math.exp(-t / 2)).toFixed(3))].join("  "));
  return [...head, ...rows].join("\n");
}

test("#4132: a Maxwell ground B-field file gives a ground loop of its own size, waveform and B-field unit", () => {
  const d = readTemText(maxwellText(), "line100_bfield.tem");
  const g = fileSystemGuess(d);
  assert.equal(g.ground, true);
  assert.equal(g.bfield, true);
  assert.equal(g.unit, "pT/A");
  assert.ok(Math.abs(g.loopR - Math.sqrt(10000 / Math.PI)) < 1e-9);
  assert.equal(g.turns, 2);
  assert.equal(g.rampUs, 250);
  assert.equal(g.onMs, 50);
  assert.equal(g.baseFreq, 5);
});

test("#4132: a unit per amp says B-field; an airborne CSV says neither ground nor B-field", () => {
  assert.equal(fileSystemGuess(readTemText(maxwellText({ units: "nT/A", bfield: "NO" }), "b.tem")).unit, "nT/A");
  assert.equal(fileSystemGuess(readTemText(maxwellText({ units: "uV/A", bfield: "NO" }), "c.tem")).bfield, false);
  const csv = ["LINE,X,Y,TX_ALTITUDE,DBDT_CH1,DBDT_CH2,DBDT_CH3,DBDT_CH4", "1,500000,6000000,32,1e-9,2e-10,3e-11,4e-12", "1,500010,6000000,31,1.1e-9,2.1e-10,3.2e-11,4.1e-12"].join("\n");
  const g = fileSystemGuess(readTemText(csv, "air.csv"));
  assert.equal(g.ground, false);
  assert.equal(g.bfield, false);
  assert.equal(g.unit, null);
});

test("#4132: a B-field reading per amp is sent as B per unit moment, gates inside the turn-off left out", () => {
  const d = readTemText(maxwellText(), "line100_bfield.tem");
  const z = d.groups.find((gr) => gr.component === "Z");
  const r = Math.sqrt(10000 / Math.PI), moment = Math.PI * r * r * 2; // area x turns
  const opts = { moments: [{ group: z, times: d.gateTimes(z), waveform: [[-0.05025, 0], [-0.05, 1], [-0.00025, 1], [0, 0]], rampUs: 250, frontUs: null }], system: { geom: "loop", a: r, h: 0.01 }, layers: { n: 10, first: 3, bottom: 200 } };
  const b = buildTemRequest(d, { ...opts, unit: "pT/A", momentPerAmp: moment, timeZero: "rampStart" });
  assert.equal(b.request.system.quantity, "B");
  assert.ok(Math.abs(b.scale - 1 / 20000) < 1e-15);
  // from the start of the 0.25 ms ramp-down: the 0.05, 0.1 and 0.2 ms gates are inside the turn-off
  assert.equal(b.dropped, 3);
  assert.deepEqual(b.request.moments[0].gates.map((t) => +(t * 1000).toFixed(4)), [0.15, 0.55, 1.35, 2.95, 6.15]);
  assert.ok(Math.abs(b.request.data[0][0] - 3000 * Math.exp(-0.4 / 2) / 20000) < 1e-6);
  assert.equal(isBUnit("pV"), false);
  const dbdt = buildTemRequest(d, { ...opts, unit: "pV" });
  assert.equal(dbdt.request.system.quantity, undefined);
  assert.throws(() => buildTemRequest(d, { ...opts, unit: "pT/A", momentPerAmp: 0 }), /loop's size/);
});

// TASKS.csv #4140 — with the loop's corners in the file, each receiver goes to the engine at its own distance from the loop's centre (an
// in-loop survey's receivers are not at the centre); the engine's side is python-sidecar/tests/test_tem1d.py check_rx_offset_4140
test("#4140: a fixed loop's corners give its centre, and each station's distance from it is sent", () => {
  const d = readTemText(maxwellText({ loop: true }), "line100_bfield.tem");
  const g = fileSystemGuess(d);
  assert.deepEqual(g.centre, { x: 500100, y: 6000000 });
  assert.ok(Math.abs(g.loopR - Math.sqrt(80000 / Math.PI)) < 1e-6, "the corners' area, not TXAREA");
  const z = d.groups.find((gr) => gr.component === "Z");
  const opts = { moments: [{ group: z, times: d.gateTimes(z), waveform: [[-0.05025, 0], [-0.05, 1], [-0.00025, 1], [0, 0]], rampUs: 250 }], layers: { n: 10, first: 3, bottom: 200 }, unit: "pT/A", momentPerAmp: 1000 };
  const b = buildTemRequest(d, { ...opts, system: { geom: "loop", a: g.loopR, h: 0.01 }, loopCentre: g.centre });
  assert.deepEqual(b.request.rxOffset, [100, 50, 0, 50, 100, 150], "stations 50 m apart along the loop's long axis");
  assert.equal(buildTemRequest(d, { ...opts, system: { geom: "loop", a: g.loopR, h: 0.01 } }).request.rxOffset, undefined, "no centre: the receiver at the centre");
  assert.equal(fileSystemGuess(readTemText(maxwellText(), "a.tem")).centre, null, "no corners: no centre");
});
