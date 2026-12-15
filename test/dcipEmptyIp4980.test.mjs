// TASKS.csv #4980 — an IP column with nothing in it is no IP: no IP settings asked for a resistivity-only run
import test from "node:test";
import assert from "node:assert/strict";
import { parseDcipRows } from "../src/lib/dcip.js";
import { build3dRequest, lineIn3d } from "../src/lib/dcip3d.js";
import { mergeSavedLine } from "../src/lib/dcipBind.js";

const map = { a: "a", b: "b", m: "m", n: "n", rho: "rho", ip: "ip" };
const rows = (...ip) => ip.map((v, i) => ({ a: i * 10, b: i * 10 + 10, m: i * 10 + 20, n: i * 10 + 30, rho: 100, ip: v }));
const entry = (ip) => { const p = parseDcipRows(rows(...ip), map); return { readings: p.readings, rho: p.rho, ip, line: { x0: "0", y0: "0", x1: "100", y1: "0", ground: "100" } }; };

test("#4980 an empty or all-* column gives no IP and no IP kind; a measured 0 is IP", () => {
  for (const ip of [["", ""], ["*", "*"]]) { const p = parseDcipRows(rows(...ip), map); assert.deepEqual([p.ip, p.ipKind, p.noIp], [null, null, 0]); }
  assert.deepEqual(parseDcipRows(rows(0, ""), map).ip, [0, null]);
});
test("#4980 3D: saved all-empty IP arrays count as no IP, and send no IP uncertainty", () => {
  const l = lineIn3d(entry([null, null]), null);
  assert.equal(l.ip, null);
  const r = build3dRequest([l, lineIn3d(entry([null, null]), null)], null, { core: 10, depth: 50, pct: 2, ipPct: 5 });
  assert.equal(r.chargeability, undefined);
  assert.equal(r.ipUncertainty, undefined);
});
test("#4980 3D: thinning away every IP reading sends no IP uncertainty either", () => {
  const l = lineIn3d(entry([null, 3]), null);
  const r = build3dRequest([l], null, { core: 10, depth: 50, pct: 2, ipPct: 5, step: 2 });
  assert.equal(r.chargeability, undefined);
  assert.equal(r.ipUncertainty, undefined);
});
test("#4980 saving an older all-empty IP line again is the same data", () => {
  const old = { id: "a", readings: [[0, 10, 20, 30]], rho: [1], ip: [null], section: { s: 1 } };
  assert.deepEqual(mergeSavedLine(old, { name: "L", readings: old.readings, rho: [1], ip: null }).section, { s: 1 });
});
