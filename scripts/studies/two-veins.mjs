// TASKS.csv #5587 — two crossing veins logged under one code: the made-up cases and the pass marks, written and committed
// before src/lib/twoVeins.js had been run on any of them (docs/ideas/two-veins-under-one-code.md).   node scripts/studies/two-veins.mjs
import { pathToFileURL } from "node:url";

const RAD = Math.PI / 180;
export const SEEDS = 20;
// Second run (Main, committed before it): new seeds for every case, from FIRST_SEED. A crossing case counts only if BOTH veins have the
// detector's own minimum (4 intercepts from 3 holes), else the next seed is drawn and the passed-over ones are reported. Same marks,
// detector ca6cd8139. If a mark fails again there is no third run.
export const FIRST_SEED = 101, VEIN_MIN = 4, VEIN_HOLES = 3;
export const bothDrilled = (points) => [0, 1].every((v) => { const p = points.filter((q) => q.vein === v); return p.length >= VEIN_MIN && new Set(p.map((q) => q.holeId)).size >= VEIN_HOLES; });
// Marks: crossing at 45 / 60 / 90 degrees flagged in AT LEAST 18 of 20; each single-vein, faulted and parallel case flagged in AT MOST 1;
// 30 degrees is reported only.
export const MARKS = { cross30: null, cross45: { min: 18 }, cross60: { min: 18 }, cross90: { min: 18 }, flat: { max: 1 }, noisy: { max: 1 }, rolling: { max: 1 }, faulted: { max: 1 }, parallel: { max: 1 } };

const rng = (seed) => { let s = seed >>> 0; const u = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { u, n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) }; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const T = 2; // m, true thickness of every vein
const REACH = 130; // m, each vein goes this far from its centre
const NA = [Math.sin(60 * RAD), 0, Math.cos(60 * RAD)]; // vein A: 60 degrees to the east
const DIR = [-Math.cos(60 * RAD), 0, -Math.sin(60 * RAD)]; // every hole: to the west at 60 degrees

// B crosses A at the origin at `angle` degrees, about a line lying in A at a random heading
function crossing(angle, r) {
  const v = cross(NA, [0, 1, 0]), h = r.u() * Math.PI, axis = [0, 1, 0].map((s, i) => Math.cos(h) * s + Math.sin(h) * v[i]);
  const side = r.u() < 0.5 ? -1 : 1, c = Math.cos(side * angle * RAD), s = Math.sin(side * angle * RAD), x = cross(axis, NA);
  return NA.map((a, i) => a * c + x[i] * s);
}

// one case, one seed: 7 x 7 holes about 40 m apart -> { points: [{ x, y, z, holeId }], meanThickness }
export function drill(name, seed) {
  const r = rng(seed * 7919 + name.length * 104729 + name.charCodeAt(name.length - 1));
  const veins = [{ n: NA, c: [0, 0, 0], shift: () => 0, noise: name === "noisy" ? 2 : name === "flat" ? 0.3 : 0.5 }];
  if (name.startsWith("cross")) veins.push({ n: crossing(Number(name.slice(5)), r), c: [0, 0, 0], shift: () => 0, noise: 0.5 });
  if (name === "parallel") { const sep = 10 + 50 * r.u(); veins.push({ n: NA, c: NA.map((a) => a * sep), shift: () => 0, noise: 0.5 }); }
  if (name === "rolling") { const phase = 2 * Math.PI * r.u(); veins[0].shift = (p) => 8 * Math.sin((2 * Math.PI * p[1]) / 300 + phase); }
  if (name === "faulted") { const at = -30 + 60 * r.u(), by = 5 + 23 * r.u(); veins[0].shift = (p) => (p[1] > at ? by : 0); }
  const points = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const collar = [87 + (i - 3) * 40 + 10 * (r.u() - 0.5), (j - 3) * 40 + 10 * (r.u() - 0.5), 150], holeId = `H${i}-${j}`;
    for (const [vein, v] of veins.entries()) {
      const along = dot(v.n, DIR);
      if (Math.abs(along) < 0.17) continue; // the hole runs along the vein
      const t = dot(v.n, v.c.map((c, k) => c - collar[k])) / along;
      if (!(t > 0 && t < 300)) continue;
      const p = collar.map((c, k) => c + DIR[k] * t);
      if (Math.hypot(p[0] - v.c[0], p[1] - v.c[1], p[2] - v.c[2]) > REACH) continue;
      const off = v.shift(p) + v.noise * r.n(), q = p.map((c, k) => c + v.n[k] * off);
      points.push({ x: q[0], y: q[1], z: q[2], holeId, vein });
    }
  }
  return { points, meanThickness: T };
}

async function main() {
  const { twoVeins } = await import("../../src/lib/twoVeins.js");
  let failed = 0;
  for (const [name, mark] of Object.entries(MARKS)) {
    let flagged = 0, n = 0, counted = 0, passed = 0;
    for (let seed = FIRST_SEED; counted < SEEDS && seed < FIRST_SEED + 1000; seed++) {
      const d = drill(name, seed);
      if (name.startsWith("cross") && !bothDrilled(d.points)) { passed++; continue; }
      counted++; n += d.points.length; if (twoVeins(d.points, { meanThickness: d.meanThickness })) flagged++;
    }
    if (counted < SEEDS) throw new Error(`${name}: only ${counted} seeds counted`);
    const pass = !mark || (mark.min != null ? flagged >= mark.min : flagged <= mark.max);
    if (!pass) failed++;
    console.log(`${name.padEnd(9)} flagged ${String(flagged).padStart(2)}/${SEEDS}  mean intercepts ${Math.round(n / SEEDS)}  passed over ${passed}  ${!mark ? "reported only" : `mark ${mark.min != null ? ">= " + mark.min : "<= " + mark.max}: ${pass ? "PASS" : "FAIL"}`}`);
  }
  console.log(failed ? `${failed} mark(s) failed` : "every mark passed");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
