// TASKS.csv #5589 — a steep vein drilled across is modelled; one section of holes is still refused.
import test from "node:test";
import assert from "node:assert/strict";
import { buildVeinModel } from "../src/lib/vein.js";

const R = Math.PI / 180;
const normal = (dip, dipDir) => ({ x: Math.sin(dipDir * R) * Math.sin(dip * R), y: Math.cos(dipDir * R) * Math.sin(dip * R), z: Math.cos(dip * R) });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
let seed = 7;
const noise = (s) => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * s; };

// a 2 m sheet through the origin, cut by a straight hole aimed at (along strike y, depth below the origin) from `side`
function cut(dip, id, y, depth, { dipHole = 50, side = 1, wander = 0, pick = 0 } = {}) {
  const n = normal(dip, 90), target = { x: (depth * n.z) / n.x + noise(wander), y: y + noise(wander), z: -depth };
  const d = { x: -side * Math.cos(dipHole * R), y: 0, z: -Math.sin(dipHole * R) };
  const at = (off) => { const t = (off - dot(n, target)) / dot(n, d) + noise(pick); return { x: target.x + d.x * t, y: target.y + d.y * t, z: target.z + d.z * t }; };
  const a = at(side), b = at(-side);
  return { holeId: id, hw: a, fw: b };
}
const sheet = (dip, o) => [0, 1, 2, 3].flatMap((i) => [50, 150, 250].map((depth, j) => cut(dip, `H${i}${j}`, i * 167, depth, typeof o === "function" ? o(i, j) : o)));
const errorDeg = (model, dip) => { const n = normal(model.plane.dip, model.plane.dipDir), t = normal(dip, 90); return Math.acos(Math.min(1, Math.abs(dot(n, t)))) / R; };

test("a steep vein drilled across is fitted at every dip", () => {
  for (const dip of [60, 82, 85, 88, 90]) assert.ok(errorDeg(buildVeinModel(sheet(dip)), dip) < 0.5, `dip ${dip}`);
});

test("drilled from both sides, and with noisy picks: within 2 degrees", () => {
  for (const dip of [85, 90]) {
    assert.ok(errorDeg(buildVeinModel(sheet(dip, (i) => ({ side: i % 2 ? -1 : 1 }))), dip) < 0.5);
    assert.ok(errorDeg(buildVeinModel(sheet(dip, { pick: 2 })), dip) < 2);
  }
});

const refused = (ints, why) => assert.throws(() => buildVeinModel(ints), (e) => e.attitude === true, why);

test("one section of holes stays refused: straight, a vertical fan, wandering, noisy", () => {
  for (const dip of [45, 75, 85, 90]) {
    refused([40, 100, 160, 220, 280].map((depth, k) => cut(dip, `S${k}`, 0, depth)), `section ${dip}`);
    refused([35, 45, 55, 65, 75].map((dipHole, k) => cut(dip, `F${k}`, 0, 60 + k * 50, { dipHole })), `fan ${dip}`);
    refused([40, 100, 160, 220, 280].map((depth, k) => cut(dip, `W${k}`, 0, depth, { wander: 1, pick: 1 })), `wander ${dip}`);
  }
});
