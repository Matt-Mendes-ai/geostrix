// TASKS.csv #5268 (study #5266) — a mapped trace's dip from core picks (#5263) summed the poles of every pick whose plane reached the
// trace and struck with it. A neighbouring fault with the same strike but dipping the other way passed both tests, and the two sets of
// poles cancelled to a nearly flat plane (12° where the fault dips 50°). Now the picks are split by the side they dip to, and the side
// whose planes pass nearest the trace gives the dip. Made-up faults only.
import test from "node:test";
import assert from "node:assert/strict";
import { tracePickAttitude, mappedFaultAttitude } from "../src/lib/faultEvidence.js";

const D = Math.PI / 180;
const ground = () => 400;
// the trace: east-west at y = 1000 on flat ground; its fault dips 50 north (000)
const trace = [[0, 1000], [500, 1000], [1000, 1000]];
const own = [200, 500, 800].map((x, i) => { const depth = 100 + 40 * i; return { x, y: 1000 + depth / Math.tan(50 * D), z: 400 - depth, dip: 50, azimuth: 0 }; });
// a second fault, its trace 100 m south (y = 900), dipping 65 south (180): its planes reach the ground 100 m from the trace
const other = [300, 600, 900].map((x, i) => { const depth = 80 + 50 * i; return { x, y: 900 - depth / Math.tan(65 * D), z: 400 - depth, dip: 65, azimuth: 180 }; });

test("a neighbouring fault dipping the other way does not flatten the trace's dip", () => {
  const a = tracePickAttitude(trace, [...own, ...other], { ground });
  assert.ok(a, "found");
  assert.equal(a.n, 3, "only the three picks on its own plane");
  assert.ok(Math.abs(a.dip - 50) < 1, `dip ${a.dip}`);
  assert.ok(Math.min(a.dipDir, 360 - a.dipDir) < 1, `dip direction ${a.dipDir}`);
});

test("the nearer side wins even when the other side has more picks", () => {
  const more = [...other, ...other.map((p) => ({ ...p, x: p.x + 50 }))];
  const a = tracePickAttitude(trace, [...own, ...more], { ground });
  assert.equal(a.n, 3);
  assert.ok(Math.abs(a.dip - 50) < 1, `dip ${a.dip}`);
  // the other fault's own trace takes the other fault's picks
  const b = tracePickAttitude([[0, 900], [1000, 900]], [...own, ...more], { ground });
  assert.equal(b.n, 6);
  assert.ok(Math.abs(b.dip - 65) < 1 && Math.abs(b.dipDir - 180) < 1, `${b.dip}/${b.dipDir}`);
});

test("picks all dipping one way are used as before; the mapped attitude follows", () => {
  const a = tracePickAttitude(trace, own, { ground });
  assert.equal(a.n, 3);
  const m = mappedFaultAttitude({ attributes: { name: "F9 fault", type: "fault" } }, trace, [], 500, { picks: [...own, ...other], ground });
  assert.equal(m.source, "picks");
  assert.ok(Math.abs(m.dip - 50) < 1 && Math.min(m.dipDir, 360 - m.dipDir) < 1, `${m.dip}/${m.dipDir}`);
});
