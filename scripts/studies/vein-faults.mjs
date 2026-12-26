// TASKS.csv #5586 step 2 ("B2") — a vein across a built fault, measured with today's ends. The rule, the made-up veins and the pass marks are in
// docs/ideas/vein-across-a-fault.md, committed before the first run. Synthetic veins, seeded.   node scripts/studies/vein-faults.mjs [seeds] [--json file]
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { buildVeinModel } from "../../src/lib/vein.js";
import { sheetedPlanes, foldTest, normalOf } from "../../src/lib/sheetedPlanes.js";
import { faultBlocks, cutVein } from "../../src/lib/veinFaults.js";

const RAD = Math.PI / 180;
const v3 = (x, y, z) => ({ x, y, z });
const add = (p, d, k = 1) => v3(p.x + d.x * k, p.y + d.y * k, p.z + d.z * k);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const unit = (a) => { const l = Math.hypot(a.x, a.y, a.z); return v3(a.x / l, a.y / l, a.z / l); };

// seeded: u() in [0,1), n() standard normal
export function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, n: () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u()) };
}

// the vein: dips 70 to 090; u along strike (north), v up dip, n its upward normal
const D = 70 * RAD, U = v3(0, 1, 0), V = v3(-Math.cos(D), 0, Math.sin(D)), N = v3(Math.sin(D), 0, Math.cos(D));
const at = (u, v, w) => add(add(add(v3(0, 0, 0), U, u), V, v), N, w);
const T = 2; // true thickness, m
const HOLE = v3(-Math.cos(50 * RAD), 0, -Math.sin(50 * RAD)); // drilled to the west, 50 degrees down

// a fault: its upward unit normal m, and where it crosses the vein's u axis
const faultNormal = (dip, dipDir) => unit(v3(Math.sin(dip * RAD) * Math.sin(dipDir * RAD), Math.sin(dip * RAD) * Math.cos(dipDir * RAD), Math.cos(dip * RAD)));
const faultAt = (dip, dipDir, u0) => { const m = faultNormal(dip, dipDir), p = at(u0, 0, 0); return { m, p, side: (x) => dot(m, x) - dot(m, p) }; };
// u at which the fault crosses the plane w at down-dip v
const lineU = (f, v, w) => -f.side(at(0, v, w)) / dot(f.m, U);

// the fault as a triangle mesh, as a built one is: a square of 2 * half metres in the fault's plane about its point, keeping the part `keep` says
export function meshOf(f, half = 600, keep = () => true, step = 40) {
  const a = unit(cross(f.m, Math.abs(f.m.z) < 0.9 ? v3(0, 0, 1) : v3(1, 0, 0))), b = unit(cross(f.m, a)), n = Math.round((2 * half) / step), positions = [], indices = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const p = add(add(f.p, a, -half + i * step), b, -half + j * step); positions.push(p.x, p.y, p.z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = j * (n + 1) + i;
    for (const t of [[p, p + 1, p + n + 2], [p, p + n + 2, p + n + 1]]) {
      const c = t.reduce((s, k) => add(s, v3(positions[3 * k], positions[3 * k + 1], positions[3 * k + 2]), 1 / 3), v3(0, 0, 0));
      if (keep(c)) indices.push(...t);
    }
  }
  return { positions, indices };
}

// the slips: dip slip along the fault's own down-dip line, strike slip along its strike
const across = (slip) => dot(slip, N);
const SOUTH_NORMAL = [-125, -75, -25], NORTH = [25, 75, 125], VS = [-50, 0, 50];
const grid = (us, vs) => us.flatMap((u) => vs.map((v) => [u, v]));

// one case -> { faults: [{f, mesh}], blocks: [{ off(v): the block's offset across the vein, holes: [[du, v]], left: index of the fault at its low-u side or null, right }] }
export function caseOf(kind) {
  const steep = faultAt(80, 0, 0), strikeSlip = across(v3(30, 0, 0));
  const dd80 = v3(0, Math.cos(80 * RAD), -Math.sin(80 * RAD));
  const two = (off, north = grid(NORTH, VS), f = steep, mesh = meshOf(f)) => ({
    faults: [{ f, mesh }],
    blocks: [{ off: () => 0, holes: grid(SOUTH_NORMAL, VS), hi: 0 }, { off: typeof off === "function" ? off : () => off, holes: north, lo: 0 }],
  });
  if (kind === "normal") return two(across(v3(0, 40 * dd80.y, 40 * dd80.z)));
  if (kind === "reverse") return two(-across(v3(0, 40 * dd80.y, 40 * dd80.z)));
  if (kind === "strike-slip") return two(strikeSlip);
  if (kind === "small") return two(5);
  if (kind === "oblique") {
    const f = faultAt(60, 35, 0), m = f.m, down = unit(v3(Math.cos(60 * RAD) * Math.sin(35 * RAD), Math.cos(60 * RAD) * Math.cos(35 * RAD), -Math.sin(60 * RAD))), strike = unit(cross(m, down));
    return two(Math.abs(across(add(add(v3(0, 0, 0), down, 15), strike.x > 0 ? strike : add(v3(0, 0, 0), strike, -1), 20))), grid(NORTH, VS), f);
  }
  if (kind === "few-2") return two(strikeSlip, [[25, 0], [75, 50]]);
  if (kind === "few-1") return two(strikeSlip, [[25, 0]]);
  if (kind === "two faults") {
    const a = faultAt(80, 0, -60), b = faultAt(80, 0, 60);
    return { faults: [{ f: a, mesh: meshOf(a) }, { f: b, mesh: meshOf(b) }], blocks: [
      { off: () => 0, holes: grid([-75, -25], VS), hi: 0 },
      { off: () => 15, holes: grid([-35, 0, 35], VS), lo: 0, hi: 1, abs: true },
      { off: () => -20, holes: grid([25, 75], VS), lo: 1 },
    ] };
  }
  if (kind === "rolling" || kind === "noisy") return { ...two(15), roll: kind === "rolling" ? (u) => 8 * Math.sin((2 * Math.PI * u) / 300) : null, noise: kind === "noisy" ? 1.5 : 0.2 };
  // nothing may change
  const whole = [{ off: () => 0, holes: grid([...SOUTH_NORMAL, ...NORTH], VS) }];
  if (kind === "no fault") return { faults: [], blocks: whole };
  if (kind === "far") { const f = faultAt(80, 0, 500); return { faults: [{ f, mesh: meshOf(f, 200) }], blocks: whole }; }
  if (kind === "off to one side") return { faults: [{ f: steep, mesh: meshOf(steep, 600, (c) => c.x > 200) }], blocks: whole };
  if (kind === "along the vein") { const f = { m: N, p: v3(0, 0, 0), side: (x) => dot(N, x) }; return { faults: [{ f, mesh: meshOf(f) }], blocks: whole }; }
  if (kind === "past the holes") { const f = faultAt(80, 0, 165); return { faults: [{ f, mesh: meshOf(f) }], blocks: whole }; }
  if (kind === "dying") {
    // offset full (28 m) from the top row up, none at the tip (v = 0) and below; the surface ends at the tip's height
    const tipZ = at(0, 0, 0).z, f = steep;
    return two((v) => strikeSlip * Math.max(0, Math.min(1, v / 50)), grid(NORTH, VS), f, meshOf(f, 600, (c) => c.z > tipZ, 10));
  }
  throw new Error(kind);
}

// one seed of a case -> intercepts and what is true of them. flat: the same holes and picks on the same vein with no offset
export function make(kind, seed, flat = false) {
  const c = caseOf(kind), r = rng(seed), intercepts = [], block = [], noise = c.noise ?? 0.2;
  let hole = 0;
  c.blocks.forEach((b, bi) => {
    for (const [du, v0] of b.holes) {
      const a = 2 * Math.PI * r.u(), m = 10 * Math.sqrt(r.u()), v = v0 + m * Math.sin(a), off = b.off(v0);
      // du is from the fault the block hangs on, measured in the block's own place; a middle block's (abs) is from the origin
      const ref = b.abs ? null : b.lo != null ? c.faults[b.lo].f : b.hi != null ? c.faults[b.hi].f : null;
      const u = du + m * Math.cos(a) + (ref ? lineU(ref, v, off) : 0);
      const roll = c.roll ? c.roll(u) : 0, p = at(u, v, (flat ? 0 : off) + roll), half = T / 2 / Math.abs(dot(HOLE, N));
      const h1 = noise * r.n(), h2 = noise === 0.2 ? noise * r.n() : h1, depth = 300 - p.z;
      intercepts.push({ holeId: `DH-${hole++}`, from: depth - half + h1, to: depth + half + h2, hw: add(p, HOLE, -half + h1), fw: add(p, HOLE, half + h2) });
      block.push(bi);
    }
  });
  return { c, intercepts, block };
}

const midOf = (i) => v3((i.hw.x + i.fw.x) / 2, (i.hw.y + i.fw.y) / 2, (i.hw.z + i.fw.z) / 2);

// one list of intercepts as the app builds a vein: one fit; curved when folded; else flat, in parallel sheets when they part along the pole
export function sheetsOf(ints, sizes = {}) {
  let model;
  try { model = buildVeinModel(ints, sizes); } catch (e) { if (!e.attitude || !sizes.lead) throw e; model = buildVeinModel(ints, { ...sizes, dip: sizes.lead.dip, dipDir: sizes.lead.dipDir }); }
  const setN = normalOf(model.plane.dip, model.plane.dipDir), all = ints.map((_, i) => i);
  if (foldTest(ints.map(midOf), setN).folded) return { whole: model, pieces: [{ model, ids: all }], folded: true };
  const flat = (ids) => ({ model: buildVeinModel(ids.map((i) => ints[i]), { cellSize: model.grid.cellSize, searchRadius: model.grid.searchRadius, dip: model.plane.dip, dipDir: model.plane.dipDir, planar: true }), ids });
  const sh = sheetedPlanes(ints.map(midOf), { normal: setN, gapM: Math.max(15, 4 * model.thickness.trueMean), minPoints: 1 }), sheets = sh.ok ? sh.sets[0].sheets : [];
  return { whole: model, pieces: sheets.length > 1 ? sheets.map((s) => flat(s.ids)) : [flat(all)] };
}

// B2: today's, unless built faults cut the vein
export function b2(ints, meshes) {
  const today = sheetsOf(ints), blocks = faultBlocks(ints, meshes, poleOf(today.whole));
  if (!blocks) return { ...today, cut: false };
  const sizes = { searchRadius: today.whole.grid.searchRadius, cellSize: today.whole.grid.cellSize };
  let lead = null;
  const pieces = blocks.flatMap((b) => {
    const list = b.ids.map((i) => ints[i]), r = sheetsOf(list, { ...sizes, lead: lead || today.whole.plane });
    lead = lead || r.whole.plane;
    return r.pieces.map((p) => ({ model: cutVein(p.model, b.keep), ids: p.ids.map((k) => b.ids[k]), keep: b.keep }));
  });
  return { pieces, cut: true, blocks };
}
export const poleOf = (model) => { const n = normalOf(model.plane.dip, model.plane.dipDir); return v3(n[0], n[1], n[2]); };

// the solid's own volume: the tetrahedra of its closed mesh
export function volumeOf(solid) {
  let s = 0;
  const o = solid.positions[0];
  for (const f of solid.faces) {
    const [a, b, c] = f.map((k) => add(solid.positions[k], o, -1));
    s += dot(a, cross(b, c)) / 6;
  }
  return s;
}
const totalVolume = (res) => res.pieces.reduce((s, p) => s + volumeOf(p.model.solid), 0);
const misfit = (res) => ({ rms: Math.sqrt(res.pieces.reduce((s, p) => s + p.model.checks.contactResidualRms ** 2 * p.ids.length, 0) / res.pieces.reduce((s, p) => s + p.ids.length, 0)), max: Math.max(...res.pieces.map((p) => p.model.checks.contactResidualMax)) });

// is the in-vein point (u, v) covered by a wall? its triangles seen along the pole
function covers(wall, u, v) {
  return wall.faces.some((f) => {
    const [a, b, c] = f.map((k) => ({ u: dot(wall.positions[k], U), v: dot(wall.positions[k], V) }));
    const s = (p, q) => (q.u - p.u) * (v - p.v) - (q.v - p.v) * (u - p.u), x = s(a, b), y = s(b, c), z = s(c, a);
    return (x >= -1e-9 && y >= -1e-9 && z >= -1e-9) || (x <= 1e-9 && y <= 1e-9 && z <= 1e-9);
  });
}

export function runCase(kind, seed) {
  const { c, intercepts, block } = make(kind, seed), meshes = c.faults.map((f) => f.mesh);
  const today = sheetsOf(intercepts), res = b2(intercepts, meshes);
  const out = { cut: res.cut, pieces: res.pieces.length, today: { ...misfit(today), volume: totalVolume(today), pieces: today.pieces.length }, b2: { ...misfit(res), volume: totalVolume(res) } };
  const same = (a) => JSON.stringify(a.pieces.map((p) => [p.model.hangingwall.positions, p.model.footwall.positions, p.model.solid.faces]));
  out.same = same(today) === same(res);
  if (kind === "dying" || !c.blocks.some((b) => b.lo != null || b.hi != null)) return out;
  out.twin = totalVolume(sheetsOf(make(kind, seed, true).intercepts));
  out.once = JSON.stringify(res.pieces.flatMap((p) => p.ids).sort((a, b) => a - b)) === JSON.stringify(intercepts.map((_, i) => i));
  out.wall = 0; out.past = 0; out.missed = 0; out.sampled = 0;
  const R = today.whole.grid.searchRadius;
  for (const p of res.pieces) {
    const bi = block[p.ids[0]], b = c.blocks[bi];
    const keep = p.keep || (() => 1);
    for (const [wall, sign] of [[p.model.hangingwall, 1], [p.model.footwall, -1]]) {
      // the true wall of this block: off along the pole, plus the roll where there is one
      for (const x of wall.positions) {
        const roll = c.roll ? c.roll(dot(x, U)) : 0;
        out.wall = Math.max(out.wall, Math.abs(dot(x, N) - (b.off(0) + roll + (sign * T) / 2)));
        out.past = Math.max(out.past, -keep(x));
      }
    }
    // at each fault of this block: half a metre in from the fault's line on the true wall, everywhere within Search of one of the block's intercepts
    for (const [fi, into] of [[b.lo, 1], [b.hi, -1]]) {
      if (fi == null) continue;
      for (const [wall, sign] of [[p.model.hangingwall, 1], [p.model.footwall, -1]]) for (let v = -50; v <= 50; v += 5) {
        const w = b.off(0) + (sign * T) / 2, u = lineU(c.faults[fi].f, v, w) + into * 0.5;
        const near = block.some((k, i) => k === bi && Math.hypot(dot(midOf(intercepts[i]), U) - u, dot(midOf(intercepts[i]), V) - v) <= R - 2 * (today.whole.grid.cellSize));
        if (!near) continue;
        out.sampled++;
        if (!res.pieces.some((q) => block[q.ids[0]] === bi && covers(q.model[sign > 0 ? "hangingwall" : "footwall"], u, v))) out.missed++;
      }
    }
  }
  return out;
}

export const CUT = ["normal", "reverse", "strike-slip", "small", "oblique", "few-2", "few-1", "two faults"];
export const UNCHANGED = ["no fault", "far", "off to one side", "along the vein", "past the holes", "dying"];
export const REPORTED = ["rolling", "noisy"];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const seeds = Number(process.argv[2]) || 20, res = {};
  for (const k of [...CUT, ...UNCHANGED, ...REPORTED]) res[k] = Array.from({ length: seeds }, (_, s) => runCase(k, 6000 + s));
  const hi = (k, f) => Math.max(...res[k].map(f)), lo = (k, f) => Math.min(...res[k].map(f)), pct = (a, b) => (100 * (a - b)) / b, n = (k, f) => res[k].filter(f).length, f = (x, d = 2) => x.toFixed(d);
  const med = (k, g) => { const a = res[k].map(g).sort((x, y) => x - y); return a[a.length >> 1]; };
  console.log(`${seeds} seeds, 6000 on\n`);
  const marks = {};
  for (const k of [...CUT, ...REPORTED]) {
    const m = {
      1: hi(k, (r) => r.wall) <= 1.0,
      2: hi(k, (r) => r.b2.rms) <= 0.5 && hi(k, (r) => r.b2.max) <= 1.0,
      3: res[k].every((r) => Math.abs(pct(r.b2.volume, r.twin)) <= 10),
      4: hi(k, (r) => r.past) <= 0.5 && res[k].every((r) => r.missed === 0 && r.sampled > 0),
      5: res[k].every((r) => r.once),
    };
    if (CUT.includes(k)) marks[k] = m;
    console.log(`${k}: cut ${n(k, (r) => r.cut)}/${seeds}, pieces ${lo(k, (r) => r.pieces)}-${hi(k, (r) => r.pieces)}`);
    console.log(`  today: misfit worst ${f(hi(k, (r) => r.today.max))} m (rms, median ${f(med(k, (r) => r.today.rms))}); volume against the unfaulted twin ${f(pct(med(k, (r) => r.today.volume), med(k, (r) => r.twin)), 0)} %`);
    console.log(`  B2: walls off the true vein ${f(hi(k, (r) => r.wall))} m; misfit rms ${f(hi(k, (r) => r.b2.rms))} worst ${f(hi(k, (r) => r.b2.max))} m; volume against the twin ${f(lo(k, (r) => pct(r.b2.volume, r.twin)), 1)}..${f(hi(k, (r) => pct(r.b2.volume, r.twin)), 1)} %; past the fault ${f(hi(k, (r) => r.past))} m; not reached ${res[k].reduce((s, r) => s + r.missed, 0)} of ${res[k].reduce((s, r) => s + r.sampled, 0)}; marks failed: ${Object.entries(m).filter(([, ok]) => !ok).map(([x]) => x).join(" ") || "none"}`);
  }
  for (const k of UNCHANGED) {
    marks[k] = { 6: res[k].every((r) => r.same && !r.cut) };
    console.log(`${k}: cut ${n(k, (r) => r.cut)}/${seeds}, the same as with no fault ${n(k, (r) => r.same)}/${seeds}; misfit worst ${f(hi(k, (r) => r.b2.max))} m${marks[k][6] ? "" : "; MARK 6 FAILED"}`);
  }
  console.log("\nall marks:", Object.values(marks).every((m) => Object.values(m).every(Boolean)) ? "PASS" : "FAIL");
  const j = process.argv.indexOf("--json"); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify({ res, marks }, null, 1));
}
