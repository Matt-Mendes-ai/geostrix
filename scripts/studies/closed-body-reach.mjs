// TASKS.csv #5590 — how far a closed body should reach: made-up bodies on the real hole layouts of the bundled samples, built with
// the app's own steps. The method and the pass marks are in docs/ideas/closed-body-reach.md, written before the first run.
//   node scripts/studies/closed-body-reach.mjs [--count | --smoke] [--json file]      (--count: only how many bodies each layout holds)
//   node scripts/studies/closed-body-reach.mjs --between real | patterns | review [--only name] [--part i/n] [--json file]      (TASKS.csv #5721; --report files...: the tables from the parts' files)
//   node scripts/studies/closed-body-reach.mjs --told real | patterns | review [--json file]      (#5721: how often "the limit cuts ground between holes inside the unit" would show; --told-report files...)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Papa from "papaparse";
import { Delaunay } from "d3-delaunay";
import { meshBodies } from "../../src/lib/meshBodies.js";
import { desurveyHole } from "../../src/lib/desurvey.js";
import { samplePointsFromIntervals, estimateDenseGrid } from "../../src/lib/estimation.js";
import { MAX_BLOCKS } from "../../src/lib/estimationMeta.js";
import { marchingCubes } from "../../src/lib/marchingCubes.js";
import { farFromSamples } from "../../src/lib/haloSupport.js";
import { autoHaloParams, autoBodyParams, splitIntervalForSampling } from "../../src/lib/viewer/geomathModelling.js";

export const FIT = ["geomet", "gsq_black_mountain", "gsq_edinburgh_park", "qld_century", "wa_iron", "wa_uranium", "wa_zinc_copper"];
export const HELD = ["gsq_altia_south", "gsq_cloncurry", "qc_rouyn_noranda", "wa_gold", "wa_lead_zinc", "wa_wallaby", "yk_macpass"];
const SHAPES = ["plug", "irregular", "lens"], PER_SHAPE = 6, TRIES = 600;
const RULES = [["R0", 1, null], ["R1", 0.75, null], ["R2", 0.5, null], ["K75", 1, 0.75], ["K50", 1, 0.5], ["K35", 1, 0.35]];
const Q = ["Q0", "Q1", "Q2", "Q3", "Q4"];

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../sample_data");
const read = (d, f) => { const p = path.join(ROOT, d, f); return fs.existsSync(p) ? Papa.parse(fs.readFileSync(p, "utf8").replace(/^\ufeff/, ""), { header: true, skipEmptyLines: true }).data : []; };
const num = (x) => (x === "" || x == null ? NaN : Number(x));
const median = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function load(d) {
  const survey = read(d, "survey.csv").map((r) => ({ hole_id: r.hole_id, depth: num(r.depth), azimuth: num(r.azimuth || r.azimuth_grid || r.azimuth_true), dip: num(r.dip) })).filter((r) => [r.depth, r.azimuth, r.dip].every(Number.isFinite));
  const sign = median(survey.map((r) => r.dip)) < 0 ? -1 : 1; // the app holds dip positive downward
  for (const r of survey) r.dip *= sign;
  const bySurvey = Map.groupBy(survey, (r) => r.hole_id);
  const collars = read(d, "collars.csv").map((c) => ({ hole_id: c.hole_id, x: num(c.x), y: num(c.y), z: num(c.z), length: num(c.length), azimuth: num(c.azimuth), dip: num(c.dip) * sign })).filter((c) => [c.x, c.y, c.z, c.length].every(Number.isFinite));
  const traces = collars.map((c) => ({ hole_id: c.hole_id, collar: c, survey: bySurvey.get(c.hole_id) || [], pts: desurveyHole(c, bySurvey.get(c.hole_id) || []) })).filter((t) => t.pts.length > 1);
  const used = traces.map((t) => t.collar);
  const auto = autoHaloParams(used, traces.map((t) => ({ hole_id: t.hole_id, pts: t.pts, wx: t.pts.map((p) => p.x), wy: t.pts.map((p) => p.y), wz: t.pts.map((p) => p.z) })));
  return { traces, collars: used, auto };
}

// points down a trace, every `step` metres of hole at most
function walk(pts, step, fn) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = b.md - a.md, n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; fn(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.md + L * (k / n), a.md + L * ((k + 1) / n)); }
  }
}
// is some point of a set within `dist`?
function hashed(points, dist) {
  const at = (v) => Math.floor(v / dist), m = new Map();
  for (const p of points) { const k = `${at(p.x)},${at(p.y)},${at(p.z)}`; (m.get(k) || m.set(k, []).get(k)).push(p); }
  return (x, y, z) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const p of m.get(`${at(x) + a},${at(y) + b},${at(z) + c}`) || []) if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 <= dist * dist) return true;
    return false;
  };
}
const groundOf = (collars) => (x, y) => { let z = 0, best = Infinity; for (const c of collars) { const d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < best) { best = d; z = c.z; } } return z; };

// ---- the made-up body ----
function makeBody(shape, S, centre, R) {
  const span = (a, b) => a + (b - a) * R();
  const ax = shape === "plug" ? [span(0.8, 1.3), span(0.8, 1.3), span(1.2, 2.5)] : shape === "irregular" ? [span(0.8, 1.8), span(0.8, 1.8), span(0.8, 1.8)] : [span(1.2, 2.5), span(1, 2), span(0.15, 0.35)];
  const yaw = span(0, 2 * Math.PI), tilt = span(0, shape === "lens" ? Math.PI / 3 : Math.PI / 6), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const rows = [[cy, sy, 0], [-sy * ct, cy * ct, st], [sy * st, -cy * st, ct]]; // the body's own axes
  const amp = shape === "irregular" ? 0.3 : 0, p1 = span(0, 2 * Math.PI), p2 = span(0, 2 * Math.PI);
  const a = ax.map((v) => v * S), edge = (u, v, w, r) => 1 + amp * Math.sin(3 * Math.atan2(v, u) + p1) * Math.sin(2 * Math.acos(Math.max(-1, Math.min(1, w / (r || 1)))) + p2);
  const insideLocal = (u, v, w) => { const r = Math.hypot(u, v, w); return r <= edge(u, v, w, r); };
  const inside = (x, y, z) => { const d = [x - centre.x, y - centre.y, z - centre.z], q = rows.map((e, i) => (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / a[i]); return insideLocal(q[0], q[1], q[2]); };
  const world = (u) => ({ x: centre.x + rows[0][0] * u[0] * a[0] + rows[1][0] * u[1] * a[1] + rows[2][0] * u[2] * a[2], y: centre.y + rows[0][1] * u[0] * a[0] + rows[1][1] * u[1] * a[1] + rows[2][1] * u[2] * a[2], z: centre.z + rows[0][2] * u[0] * a[0] + rows[1][2] * u[1] * a[1] + rows[2][2] * u[2] * a[2] });
  const points = (n) => { const out = [], h = 1 + amp; let tried = 0; while (out.length < n) { const u = [span(-h, h), span(-h, h), span(-h, h)]; tried++; if (insideLocal(...u)) out.push(world(u)); } return { out, volume: (n / tried) * (2 * h) ** 3 * a[0] * a[1] * a[2] }; };
  return { inside, points, bound: Math.max(...a) * (1 + amp) };
}

// the logged runs "in" down a hole
function runsOf(t, body, step) {
  const runs = [];
  walk(t.pts, step, (x, y, z, from, to) => { if (body.inside(x, y, z)) { const last = runs[runs.length - 1]; if (last && from <= last.to + 1e-6) last.to = to; else runs.push({ from, to }); } });
  return runs;
}

// ---- the app's steps ----
export function points(holes, logs, cell) {
  const sub = Math.max(0.5, cell / 2), intervals = [];
  for (const t of holes) {
    const end = t.pts[t.pts.length - 1].md, rows = [];
    let at = t.pts[0].md;
    for (const r of logs.get(t.hole_id) || []) { if (r.from > at + 1e-6) rows.push([at, r.from, 0]); rows.push([r.from, r.to, 1]); at = r.to; }
    if (end > at + 1e-6) rows.push([at, end, 0]);
    for (const [from, to, v] of rows) for (const s of splitIntervalForSampling(from, to, sub)) intervals.push({ hole_id: t.hole_id, from: s.from, to: s.to, avgGrade: v });
  }
  return samplePointsFromIntervals(intervals, holes.map((t) => t.collar), holes.flatMap((t) => t.survey), desurveyHole).points;
}

export function build(pts, cell, radius, ground) {
  const inside = pts.filter((p) => p.value >= 0.5), box = {};
  for (const k of ["x", "y", "z"]) { let lo = Infinity, hi = -Infinity; for (const p of inside) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } box[`${k}min`] = lo - radius; box[`${k}max`] = hi + radius; }
  let c = cell;
  const count = (s) => ["x", "y", "z"].reduce((n, k) => n * Math.max(1, Math.round((box[`${k}max`] - box[`${k}min`]) / s)), 1);
  while (count(c) > MAX_BLOCKS * 0.75) c *= 1.5;
  const r = Math.max(radius, 1.5 * c);
  const g = estimateDenseGrid(pts, { bounds: box, cellSize: { dx: c, dy: c, dz: c }, method: "idw2", searchRadius: r, minSamples: 1, maxSamples: 16, minHoles: 1 });
  const values = Float64Array.from(g.values);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const top = ground(g.origin.x + i * c, g.origin.y + j * c); for (let k = 0; k < g.nz; k++) if (g.origin.z + k * c > top) values[i + g.nx * (j + g.ny * k)] = 0; }
  return { ...g, values, cell: c, radius: r };
}

export const clip = (g, inside, dist, keep = null) => { const near = hashed(inside, dist), values = Float64Array.from(g.values); eachNode(g, (x, y, z, n) => { if (values[n] >= 0.5 && !keep?.[n] && !near(x, y, z)) values[n] = 0; }); return { ...g, values }; };
function eachNode(g, fn) { for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) fn(g.origin.x + i * g.cell, g.origin.y + j * g.cell, g.origin.z + k * g.cell, i + g.nx * (j + g.ny * k)); }
const valueAt = (g, p) => { const i = Math.round((p.x - g.origin.x) / g.cell), j = Math.round((p.y - g.origin.y) / g.cell), k = Math.round((p.z - g.origin.z) / g.cell); return i < 0 || j < 0 || k < 0 || i >= g.nx || j >= g.ny || k >= g.nz ? 0 : g.values[i + g.nx * (j + g.ny * k)]; };

const meshOf = (g) => marchingCubes(g.values, g.nx, g.ny, g.nz, 0.5, { origin: g.origin, spacing: g.cellSize, noData: "outside" });
export function volumeOf(g, mc = meshOf(g)) {
  let v = 0;
  for (const [a, b, c] of mc.faces) { const p = mc.vertices[a], q = mc.vertices[b], r = mc.vertices[c]; v += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]); }
  return Math.abs(v) / 6;
}

const DIRS = Array.from({ length: 200 }, (_, i) => { const z = 1 - (2 * i + 1) / 200, r = Math.sqrt(1 - z * z), a = i * Math.PI * (3 - Math.sqrt(5)); return [r * Math.cos(a), r * Math.sin(a), z]; });
function shares(g, pts, inside, S) {
  const far = (samples, d) => farFromSamples(g.values, g.nx, g.ny, g.nz, g.origin, g.cellSize, 0.5, samples, d).share;
  const hull = DIRS.map((d) => inside.reduce((m, p) => Math.max(m, d[0] * p.x + d[1] * p.y + d[2] * p.z), -Infinity)), near = hashed(inside, S / 2);
  let n = 0, out = 0, either = 0;
  eachNode(g, (x, y, z, k) => {
    if (!(g.values[k] >= 0.5)) return;
    n++;
    const beyond = DIRS.some((d, i) => d[0] * x + d[1] * y + d[2] * z > hull[i] + g.cell / 2);
    if (beyond) out++;
    if (beyond || !near(x, y, z)) either++;
  });
  return { Q0: far(pts, Math.max(50, g.cell)), Q1: far(pts, S), Q2: far(inside, S / 2), Q3: n ? out / n : 0, Q4: n ? either / n : 0 };
}

function measure(g, body, truth, pts, inside, S) {
  let n = 0, wrong = 0;
  eachNode(g, (x, y, z, k) => { if (g.values[k] >= 0.5) { n++; if (!body.inside(x, y, z)) wrong++; } });
  return {
    ratio: volumeOf(g) / truth.volume, F: n ? wrong / n : 0,
    covered: truth.out.filter((p) => valueAt(g, p) >= 0.5).length / truth.out.length,
    honoured: inside.filter((p) => valueAt(g, p) >= 0.5).length / inside.length,
    ...shares(g, pts, inside, S),
  };
}

// ---- one layout ----
export function bodiesOf(name, seed) {
  const L = load(name), R = rng(seed), S = L.auto.spacing, ground = groundOf(L.collars);
  const stations = [];
  for (const t of L.traces) walk(t.pts, Math.min(5, S / 8), (x, y, z) => stations.push({ x, y, z, t }));
  const drilled = hashed(stations, 0.75 * S), step = Math.max(0.1, Math.min(0.5, S / 100)), out = [];
  for (const shape of SHAPES) {
    let got = 0;
    for (let k = 0; k < TRIES && got < PER_SHAPE; k++) {
      const s = stations[Math.floor(R() * stations.length)], centre = { x: s.x + (R() - 0.5) * S, y: s.y + (R() - 0.5) * S, z: s.z + (R() - 0.5) * S };
      const body = makeBody(shape, S, centre, R), probe = body.points(600).out;
      const under = probe.filter((p) => p.z < ground(p.x, p.y)); // a body may reach the surface: it is measured below ground
      if (under.length < 0.5 * probe.length || under.filter((p) => drilled(p.x, p.y, p.z)).length < 0.8 * under.length) continue;
      const reach2 = (body.bound + 3 * L.auto.radius) ** 2;
      const holes = L.traces.filter((t) => t.pts.some((p, i) => i % 4 === 0 && (p.x - centre.x) ** 2 + (p.y - centre.y) ** 2 + (p.z - centre.z) ** 2 <= reach2));
      const logs = new Map();
      for (const t of holes) { const r = runsOf(t, body, step); if (r.length) logs.set(t.hole_id, r); }
      if (logs.size < 5) continue;
      got++;
      out.push({ layout: name, shape, n: got, body, holes, logs, S, auto: L.auto, ground });
    }
  }
  return out;
}

function study(b) {
  const below = (p) => p.z < b.ground(p.x, p.y), big = b.body.points(40000);
  const truth = { out: b.body.points(4000).out.filter(below), volume: (big.volume * big.out.filter(below).length) / big.out.length };
  const runs = [...b.logs.values()].flat().map((r) => r.to - r.from), results = [];
  for (const [route, P] of [["halo", b.auto], ["unit", autoBodyParams(runs, b.auto)]]) {
    const pts = points(b.holes, b.logs, P.cell), inside = pts.filter((p) => p.value >= 0.5), grids = new Map(), rules = {};
    for (const [name, factor, keep] of RULES) {
      if (!grids.has(factor)) grids.set(factor, build(pts, P.cell, P.radius * factor, b.ground));
      const g = keep ? clip(grids.get(factor), inside, keep * b.S) : grids.get(factor);
      rules[name] = measure(g, b.body, truth, pts, inside, b.S);
    }
    results.push({ layout: b.layout, shape: b.shape, route, holesCut: b.logs.size, rules });
  }
  return results;
}

// ---- between the holes (#5721) ----
// 1 for every node in a triangle of the hole crossings of its level where the rule says so, from the weights of the corners logged inside
const BETWEEN = { B: (w) => Math.max(...w) >= 0.25, B50: (w) => w[0] + w[1] + w[2] >= 0.5, B3: (w, corners) => corners === 3 };
export function betweenHoles(g, holes, logs, rule = BETWEEN.B) {
  const keep = new Uint8Array(g.values.length);
  for (let k = 0; k < g.nz; k++) {
    const z = g.origin.z + k * g.cell, P = [];
    for (const t of holes) for (let i = 0; i < t.pts.length - 1; i++) {
      const a = t.pts[i], b = t.pts[i + 1];
      if ((a.z - z) * (b.z - z) > 0 || a.z === b.z) continue;
      const f = (z - a.z) / (b.z - a.z), md = a.md + (b.md - a.md) * f;
      P.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, in: (logs.get(t.hole_id) || []).some((r) => md >= r.from && md <= r.to) });
      break; // a hole's first crossing
    }
    if (P.length < 3 || !P.some((p) => p.in)) continue;
    const T = Delaunay.from(P, (p) => p.x, (p) => p.y).triangles;
    for (let n = 0; n < T.length; n += 3) {
      const [a, b, c] = [P[T[n]], P[T[n + 1]], P[T[n + 2]]], D = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (!(a.in || b.in || c.in) || Math.abs(D) < 1e-6) continue;
      const span = (u, v, w, o, m) => [Math.max(0, Math.ceil((Math.min(u, v, w) - o) / g.cell)), Math.min(m - 1, Math.floor((Math.max(u, v, w) - o) / g.cell))];
      const [i0, i1] = span(a.x, b.x, c.x, g.origin.x, g.nx), [j0, j1] = span(a.y, b.y, c.y, g.origin.y, g.ny);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = g.origin.x + i * g.cell, y = g.origin.y + j * g.cell, u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / D, v = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / D, w = 1 - u - v;
        if (Math.min(u, v, w) < -1e-9) continue;
        if (rule([a.in ? u : 0, b.in ? v : 0, c.in ? w : 0], a.in + b.in + c.in)) keep[i + g.nx * (j + g.ny * k)] = 1;
      }
    }
  }
  return keep;
}

// made-up drilling on flat ground: -> what load() gives, with W the wider spacing and `lines` the direction its bodies are sized to
const PATTERNS = {
  "lines 100 x 50": { W: 100, xy: (n) => grid2(n, 100, 50) }, "lines 160 x 40": { W: 160, xy: (n) => grid2(n, 160, 40) }, "fences 200 x 25": { W: 200, xy: (n) => grid2(n, 200, 25) },
  cluster: { W: 100, xy: (n) => [...grid2(n, 100, 100), ...grid2(30, 10, 10)] }, "single row 50": { W: 50, least: 3, xy: () => Array.from({ length: 21 }, (_, i) => [i * 50 - 500, 0]) },
  "dipping slab, lines 100 x 50": { W: 100, slab: true, xy: (n) => grid2(n, 100, 50) }, "dipping slab, square 100": { W: 100, slab: true, xy: (n) => grid2(n, 100, 100) },
  // added after the first run: in "cluster" the 100 m holes are the larger half, so S stays 100 m; here 81 holes 10 m apart outnumber 49, and S is 10 m
  "cluster, most of the holes": { W: 100, xy: () => [...grid2(300, 100, 100), ...grid2(40, 10, 10)] },
  // added after the second run: the same lines with bodies sized to the short spacing, as on the samples' layouts, so mostly narrower than the gap between two lines
  "small bodies, lines 100 x 50": { W: 100, size: 50, least: 3, xy: (n) => grid2(n, 100, 50) }, "small bodies, lines 160 x 40": { W: 160, size: 40, least: 3, xy: (n) => grid2(n, 160, 40) }, "small bodies, fences 200 x 25": { W: 200, size: 25, least: 3, xy: (n) => grid2(n, 200, 25) },
};
function grid2(half, dx, dy) { const o = []; for (let x = -Math.floor(half / dx) * dx; x <= half; x += dx) for (let y = -Math.floor(half / dy) * dy; y <= half; y += dy) o.push([x, y]); return o; }
function pattern(name) {
  const { W, xy, slab, least = 5, size = W } = PATTERNS[name], depth = 5 * W, seen = new Set();
  const collars = xy(5 * W).filter((q) => !seen.has(`${q}`) && seen.add(`${q}`)).map(([x, y], i) => ({ hole_id: `P${i}`, x: x + 0.013 * (i % 7), y: y + 0.011 * (i % 5), z: 0, length: depth, azimuth: 0, dip: 90 }));
  const traces = collars.map((c) => ({ hole_id: c.hole_id, collar: c, survey: [], pts: desurveyHole(c, []) }));
  const auto = autoHaloParams(collars, traces.map((t) => ({ hole_id: t.hole_id, pts: t.pts, wx: t.pts.map((p) => p.x), wy: t.pts.map((p) => p.y), wz: t.pts.map((p) => p.z) })));
  return { traces, collars, auto, W, slab, least, size };
}
// a slab half a W thick, 3 W along strike and down dip
function makeSlab(W, centre, dip, dipDir) {
  const d = [Math.sin(dipDir) * Math.cos(dip), Math.cos(dipDir) * Math.cos(dip), -Math.sin(dip)], s = [Math.cos(dipDir), -Math.sin(dipDir), 0], n = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]], h = [1.5 * W, 1.5 * W, 0.25 * W];
  const inside = (x, y, z) => { const q = [x - centre.x, y - centre.y, z - centre.z]; return [s, d, n].every((e, i) => Math.abs(e[0] * q[0] + e[1] * q[1] + e[2] * q[2]) <= h[i]); };
  const R = rng(99), points = (m) => ({ volume: 8 * h[0] * h[1] * h[2], out: Array.from({ length: m }, () => { const u = h.map((v) => (2 * R() - 1) * v); return { x: centre.x + s[0] * u[0] + d[0] * u[1] + n[0] * u[2], y: centre.y + s[1] * u[0] + d[1] * u[1] + n[1] * u[2], z: centre.z + s[2] * u[0] + d[2] * u[1] + n[2] * u[2] }; }) });
  return { inside, points, bound: Math.hypot(...h) };
}
function patternBodies(name, seed) {
  const L = pattern(name), R = rng(seed), out = [], S = L.auto.spacing, W = L.W, ground = () => 0, row = name.startsWith("single");
  const put = (shape, body, centre) => {
    const reach2 = (body.bound + 3 * Math.max(W, L.auto.radius)) ** 2, holes = L.traces.filter((t) => (t.collar.x - centre.x) ** 2 + (t.collar.y - centre.y) ** 2 <= reach2), logs = new Map();
    for (const t of holes) { const r = runsOf(t, body, Math.max(0.1, W / 200)); if (r.length) logs.set(t.hole_id, r); }
    if (logs.size < L.least) return false;
    out.push({ layout: name, shape, body, holes, logs, S, auto: L.auto, ground });
    return true;
  };
  const place = () => ({ x: (R() - 0.5) * W, y: row ? 0 : (R() - 0.5) * W, z: -2.5 * W + (R() - 0.5) * W });
  if (L.slab) for (const dip of [30, 45, 60]) for (const dir of [90, 0]) { const c = place(); put(`slab ${dip}, ${dir ? "across" : "along"}`, makeSlab(W, c, (dip * Math.PI) / 180, (dir * Math.PI) / 180), c); }
  else for (const shape of SHAPES) for (let k = 0, got = 0; k < TRIES && got < PER_SHAPE; k++) { const c = place(), body = makeBody(shape, L.size, c, R); if (put(shape, body, c)) got++; }
  return out;
}
// the review's made-up projects (#5721, last part): vertical holes 120 m deep on flat ground, a box logged in some of them, and a vertical dyke 10 m thick
// drilled at 60 degrees on 50 m sections. app: what the reviewer read in the app, limit on and limit off, in m3
const box = (x0, x1, y0, y1, top, foot) => ({
  inside: (x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && -z >= top && -z <= foot, bound: Math.hypot(x1 - x0, y1 - y0, foot - top) / 2,
  points: (m) => { const R = rng(99); return { volume: (x1 - x0) * (y1 - y0) * (foot - top), out: Array.from({ length: m }, () => ({ x: x0 + R() * (x1 - x0), y: y0 + R() * (y1 - y0), z: -top - R() * (foot - top) })) }; },
});
const rows = (nx, ny, dx, dy, x0 = 0, y0 = 0) => Array.from({ length: nx * ny }, (_, i) => ({ x: x0 + Math.floor(i / ny) * dx, y: y0 + (i % ny) * dy, dip: 90, length: 120 }));
const REVIEW = {
  "even grid 50 x 50": { app: [1959601, null], holes: () => rows(9, 9, 50, 50), body: box(125, 275, 125, 275, 60, 140) },
  "lines 60 x 50": { app: [1000509, 1000509], holes: () => rows(7, 5, 50, 60), body: box(75, 225, 30, 210, 40, 80) },
  "lines 100 x 50": { app: [1130564, 1677303], holes: () => rows(7, 5, 50, 100), body: box(75, 225, 50, 350, 40, 80) },
  "lines 160 x 40": { app: [745008, 1288828], holes: () => rows(7, 5, 40, 160), body: box(60, 180, 80, 560, 40, 80) },
  "16 holes 10 m apart beside 100 m drilling": { app: [40648, 167539], holes: () => [...rows(3, 3, 100, 100), ...rows(4, 4, 10, 10, 300, 0)], body: box(-50, 150, -50, 150, 40, 100) },
  "steep dyke, 50 m sections": { app: [null, null], holes: () => [0, 50, 100, 150, 200].flatMap((y) => [{ x: -23.094, y, dip: 60, length: 80 }, { x: -51.962, y, dip: 60, length: 140 }]), body: box(-5, 5, -25, 225, 15, 115) },
};
function reviewBodies() {
  return Object.entries(REVIEW).map(([layout, c]) => {
    const collars = c.holes().map((h, i) => ({ hole_id: `R${i}`, x: h.x, y: h.y, z: 0, length: h.length, azimuth: 90, dip: h.dip })), traces = collars.map((q) => ({ hole_id: q.hole_id, collar: q, survey: [], pts: desurveyHole(q, []) }));
    const auto = autoHaloParams(collars, traces.map((t) => ({ hole_id: t.hole_id, pts: t.pts, wx: t.pts.map((p) => p.x), wy: t.pts.map((p) => p.y), wz: t.pts.map((p) => p.z) }))), logs = new Map();
    for (const t of traces) { const r = runsOf(t, c.body, 0.1); if (r.length) logs.set(t.hole_id, r); }
    return { layout, shape: "review", body: c.body, holes: traces, logs, S: auto.spacing, auto, ground: () => 0 };
  });
}
// the longer search (#5721): the spacing between the holes round the unit, from the triangles at its level that have a corner logged inside. A regular
// pattern's two triangles make one hole's cell, so the spacing is the root of twice a triangle; the middle one by area, so many small ones do not decide
function wideSpacing(holes, logs) {
  const mids = [];
  for (const t of holes) for (const r of logs.get(t.hole_id) || []) walk(t.pts, 5, (x, y, z, from, to) => { if (to > r.from && from < r.to) mids.push(z); });
  const z = median(mids), P = [];
  for (const t of holes) for (let i = 0; i < t.pts.length - 1; i++) {
    const a = t.pts[i], b = t.pts[i + 1];
    if ((a.z - z) * (b.z - z) > 0 || a.z === b.z) continue;
    const f = (z - a.z) / (b.z - a.z); P.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, in: logs.has(t.hole_id) }); break;
  }
  if (P.length < 3) return NaN;
  const T = Delaunay.from(P, (p) => p.x, (p) => p.y).triangles, two = [];
  for (let n = 0; n < T.length; n += 3) { const [a, b, c] = [P[T[n]], P[T[n + 1]], P[T[n + 2]]], d = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)); if ((a.in || b.in || c.in) && d > 0.05 * Math.max((a.x - b.x) ** 2 + (a.y - b.y) ** 2, (b.x - c.x) ** 2 + (b.y - c.y) ** 2, (c.x - a.x) ** 2 + (c.y - a.y) ** 2)) two.push(d); }
  two.sort((a, b) => a - b);
  let left = two.reduce((s, v) => s + v, 0) / 2;
  for (const v of two) { left -= v; if (left <= 0) return Math.sqrt(v); }
  return NaN;
}
function between(b) {
  const wide = wideSpacing(b.holes, b.logs);
  const below = (p) => p.z < b.ground(p.x, p.y), big = b.body.points(40000), truth = { out: b.body.points(4000).out.filter(below), volume: (big.volume * big.out.filter(below).length) / big.out.length };
  const runs = [...b.logs.values()].flat().map((r) => r.to - r.from);
  return [["halo", b.auto], ["unit", autoBodyParams(runs, b.auto)]].map(([route, P]) => {
    const pts = points(b.holes, b.logs, P.cell), inside = pts.filter((p) => p.value >= 0.5), g = build(pts, P.cell, P.radius, b.ground), rules = {};
    const seen = (q) => { // measure() without the shares, which part 1 needed
      let n = 0, wrong = 0;
      eachNode(q, (x, y, z, k) => { if (q.values[k] >= 0.5) { n++; if (!b.body.inside(x, y, z)) wrong++; } });
      const mc = meshOf(q);
      return { ratio: volumeOf(q, mc) / truth.volume, F: n ? wrong / n : 0, pieces: mc.faces.length ? meshBodies(mc.faces).count : 0,
        covered: truth.out.filter((p) => valueAt(q, p) >= 0.5).length / truth.out.length, honoured: inside.filter((p) => valueAt(q, p) >= 0.5).length / inside.length };
    };
    rules.search = seen(g);
    rules.R0 = g.cell < 0.75 * b.S ? seen(clip(g, inside, 0.75 * b.S)) : rules.search; // today: no limit on cells as wide as it
    for (const [k, rule] of Object.entries(BETWEEN)) rules[k] = g.cell < 0.75 * b.S ? seen(clip(g, inside, 0.75 * b.S, betweenHoles(g, b.holes, b.logs, rule))) : rules.search;
    // the same with the search over the triangles: never shorter than today's
    const far = Math.max(b.auto.radius, 1.2 * (wide || 0)), F = route === "halo" ? far : Math.max(P.radius, autoBodyParams(runs, { ...b.auto, radius: far }).radius), h = F > P.radius ? build(pts, P.cell, F, b.ground) : g, limited = h.cell < 0.75 * b.S;
    rules["search+"] = h === g ? rules.search : seen(h);
    rules["R0+"] = h === g ? rules.R0 : limited ? seen(clip(h, inside, 0.75 * b.S)) : rules["search+"];
    for (const [k, rule] of Object.entries(BETWEEN)) rules[`${k}+`] = h === g ? rules[k] : limited ? seen(clip(h, inside, 0.75 * b.S, betweenHoles(h, b.holes, b.logs, rule))) : rules["search+"];
    return { layout: b.layout, shape: b.shape, route, holesCut: b.logs.size, S: b.S, wide, truth: truth.volume, cell: g.cell, radius: g.radius, far: h.radius, rules };
  });
}
const most = (rows, f) => rows.reduce((m, x) => Math.max(m, f(x)), -Infinity), least = (rows, f) => -most(rows, (x) => -f(x));
function betweenReport(all, set, strict) {
  const line = (rows, r) => { const s = stats(rows, r); return `${f2(s.ratio)} (${f2(least(rows, (x) => x.rules[r].ratio))} to ${f2(most(rows, (x) => x.rules[r].ratio))}), ${Math.round(100 * s.good)} %, ${f2(s.covered)}, ${f2(s.F)}, ${median(rows.map((x) => x.rules[r].pieces))} (${most(rows, (x) => x.rules[r].pieces)})`; };
  for (const route of ["halo", "unit"]) {
    const rows = all.filter((x) => x.route === route);
    console.log(`\n${set}, ${route} route (${rows.length} bodies). Each cell: volume / truth, median (smallest to largest); within 0.7 to 1.3; share of the truth inside; share of the body outside; pieces, median (most)`);
    const tried = [...Object.keys(BETWEEN), ...(rows[0].rules["R0+"] ? ["R0+", ...Object.keys(BETWEEN).map((k) => `${k}+`)] : [])], names = ["search", "R0", ...tried], t = stats(rows, "R0"); // + : with the longer search
    console.log(`| Drilling | bodies | search alone | today | ${tried.join(" | ")} |\n|---|---|${names.map(() => "---|").join("")}`);
    for (const [k, v] of [...Map.groupBy(rows, (x) => x.layout), ["all", rows]]) console.log(`| ${k} | ${v.length} | ${names.map((n) => line(v, n)).join(" | ")} |`);
    for (const k of tried) {
      const fail = judge(rows, k).filter((m) => m !== "c" && !(strict && m === "a")), a = stats(rows, k), worse = layoutFails(rows, k);
      if (!(strict ? a.good > t.good : a.good >= t.good)) fail.push("c");
      if (worse.length) fail.push(`f (${worse.join(", ")})`);
      if (!(most(rows, (x) => x.rules[k].ratio) <= 1.25 * most(rows, (x) => x.rules.R0.ratio))) fail.push("largest");
      if (!(median(rows.map((x) => x.rules[k].pieces)) <= median(rows.map((x) => x.rules.R0.pieces)))) fail.push("pieces");
      console.log(`${k}: ${fail.length ? `FAILS ${fail.join("; ")}` : "PASSES"} (median |ln ratio| ${f2(lnErr(rows, "R0"))} today, ${f2(lnErr(rows, k))}; under 0.7: ${f2(t.under)} today, ${f2(a.under)}; honoured ${f2(t.honoured)}, ${f2(a.honoured)})`);
    }
  }
}

// ---- a message instead of a rule (#5721, option 3) ----
// the ground today's limit cuts though all three holes round it are inside the unit: its share of the body kept, and the volume with the limit off
function told(b) {
  const below = (p) => p.z < b.ground(p.x, p.y), big = b.body.points(40000), truth = (big.volume * big.out.filter(below).length) / big.out.length, runs = [...b.logs.values()].flat().map((r) => r.to - r.from);
  return [["halo", b.auto], ["unit", autoBodyParams(runs, b.auto)]].map(([route, P]) => {
    const pts = points(b.holes, b.logs, P.cell), g = build(pts, P.cell, P.radius, b.ground), limited = g.cell < 0.75 * b.S, on = limited ? clip(g, pts.filter((p) => p.value >= 0.5), 0.75 * b.S) : g, all3 = limited ? betweenHoles(g, b.holes, b.logs, BETWEEN.B3) : null;
    let kept = 0, cut = 0, right = 0;
    eachNode(g, (x, y, z, n) => { if (on.values[n] >= 0.5) kept++; else if (all3?.[n] && g.values[n] >= 0.5) { cut++; if (b.body.inside(x, y, z)) right++; } });
    const v = volumeOf(on), off = limited ? volumeOf(g) : v;
    return { layout: b.layout, shape: b.shape, route, holesCut: b.logs.size, limited, share: cut / Math.max(1, kept), right: cut ? right / cut : NaN, on: v / truth, off: off / truth };
  });
}
function toldReport(all) {
  const good = (v) => v >= 0.7 && v <= 1.3, pct = (a, f) => `${Math.round(100 * share(a, f))} %`;
  for (const [set, names] of [["The samples' layouts", [...FIT, ...HELD]], ["Made-up patterns", Object.keys(PATTERNS)], ["The review's cases", Object.keys(REVIEW)]]) for (const route of ["halo", "unit"]) {
    const rows = all.filter((x) => x.route === route && names.includes(x.layout) && (set === "The review's cases") === (x.shape === "review")); if (!rows.length) continue;
    console.log(`\n${set}, ${route} route, ${rows.length} bodies\n| The cut ground is at least | shows on | volume, limit off / on: median (most) | of the truth, on, off | right on, off | nearer the truth with it off | cut ground truly in the body |\n|---|---|---|---|---|---|---|`);
    for (const [name, least] of [["one node", 1e-12], ["1 % of the body", 0.01], ["5 %", 0.05], ["10 %", 0.1], ["20 %", 0.2]]) {
      const q = rows.filter((x) => x.share >= least), up = q.map((x) => x.off / x.on);
      console.log(`| ${name} | ${q.length} (${Math.round((100 * q.length) / rows.length)} %) | ${f2(median(up))} (${f2(most(up, (v) => v))}) | ${f2(median(q.map((x) => x.on)))}, ${f2(median(q.map((x) => x.off)))} | ${pct(q, (x) => good(x.on))}, ${pct(q, (x) => good(x.off))} | ${pct(q, (x) => Math.abs(Math.log(x.off)) < Math.abs(Math.log(x.on)))} | ${f2(median(q.map((x) => x.right)))} |`);
    }
    const rest = rows.filter((x) => !(x.share >= 0.05)); console.log(`not told at 5 %: ${rest.length}; limit off / on ${f2(median(rest.map((x) => x.off / x.on)))}; right on, off ${pct(rest, (x) => good(x.on))}, ${pct(rest, (x) => good(x.off))}`);
    console.log("by drilling, shows at 1 % / 5 % / 10 % of bodies; limit off / on where it shows at 5 %");
    for (const [k, v] of Map.groupBy(rows, (x) => x.layout)) console.log(`| ${k} | ${[0.01, 0.05, 0.1].map((t) => v.filter((x) => x.share >= t).length).join(" / ")} of ${v.length} | ${f2(median(v.filter((x) => x.share >= 0.05).map((x) => x.off / x.on)))} |`);
  }
}

function reviewReport(all) {
  const n = (v) => (v == null ? "-" : Math.round(v).toLocaleString("en-CA")), names = ["R0", "search", "B", "B50", "B3", "R0+", "B+", "B50+", "B3+", "search+"];
  for (const route of ["halo", "unit"]) {
    console.log(`\nThe review's cases, ${route} route, m3 (share of the truth, pieces)\n| Case | S, wide, search, longer | true | app, limit on / off | ${names.join(" | ")} |\n|---|---|---|---|${names.map(() => "---|").join("")}`);
    for (const x of all.filter((q) => q.route === route)) console.log(`| ${x.layout} | ${[x.S, x.wide, x.radius, x.far].map((v) => Math.round(v)).join(", ")} | ${n(x.truth)} | ${REVIEW[x.layout].app.map(n).join(" / ")} | ${names.map((k) => `${n(x.rules[k].ratio * x.truth)} (${f2(x.rules[k].ratio)}, ${x.rules[k].pieces})`).join(" | ")} |`);
  }
}

// ---- the marks ----
const share = (a, f) => (a.length ? a.filter(f).length / a.length : NaN);
const lnErr = (rows, r) => median(rows.map((x) => Math.abs(Math.log(Math.max(1e-6, x.rules[r].ratio)))));
const stats = (rows, r) => ({ ratio: median(rows.map((x) => x.rules[r].ratio)), under: share(rows, (x) => x.rules[r].ratio < 0.7), good: share(rows, (x) => x.rules[r].ratio >= 0.7 && x.rules[r].ratio <= 1.3), covered: median(rows.map((x) => x.rules[r].covered)), honoured: median(rows.map((x) => x.rules[r].honoured)), F: median(rows.map((x) => x.rules[r].F)), ln: lnErr(rows, r) });
function judge(rows, r) {
  const a = stats(rows, r), t = stats(rows, "R0"), fail = [];
  if (!(a.ratio >= 0.8 && a.ratio <= 1.25)) fail.push("a");
  if (!(a.under <= t.under + 0.1)) fail.push("b");
  if (!(a.good > t.good)) fail.push("c");
  if (!(a.covered >= t.covered - 0.1)) fail.push("d");
  if (!(a.honoured >= 0.9)) fail.push("e");
  return fail;
}
const layoutFails = (rows, r) => [...Map.groupBy(rows, (x) => x.layout)].filter(([, v]) => lnErr(v, r) > lnErr(v, "R0") + 0.05).map(([k]) => k);
const qStats = (rows, q) => ({ error: median(rows.map((x) => Math.abs(x.rules.R0[q] - x.rules.R0.F))), notUnder: share(rows, (x) => x.rules.R0[q] >= x.rules.R0.F - 0.1), stated: median(rows.map((x) => x.rules.R0[q])) });
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : "-");

function report(all) {
  const fit = all.filter((x) => FIT.includes(x.layout)), held = all.filter((x) => HELD.includes(x.layout));
  console.log(`bodies x routes: fit ${fit.length}, held out ${held.length}`);
  console.log("\nPART 1, today's body: median true share F", "fit", f2(median(fit.map((x) => x.rules.R0.F))), "held", f2(median(held.map((x) => x.rules.R0.F))));
  console.log("| Candidate | fit: stated, error, not under | held: stated, error, not under |");
  for (const q of Q) { const a = qStats(fit, q), b = qStats(held, q); console.log(`| ${q} | ${f2(a.stated)}, ${f2(a.error)}, ${f2(a.notUnder)} | ${f2(b.stated)}, ${f2(b.error)}, ${f2(b.notUnder)} |`); }
  const best = [...Q].sort((a, b) => qStats(fit, a).error - qStats(fit, b).error)[0], h = qStats(held, best);
  console.log(`chosen on fit: ${best}; held out ${h.error <= 0.1 && h.notUnder >= 0.8 ? "PASSES" : "FAILS"}`);
  for (const route of ["halo", "unit"]) {
    const F = fit.filter((x) => x.route === route), H = held.filter((x) => x.route === route);
    console.log(`\nPART 2, ${route} route`);
    console.log("| Rule | fit: ratio, under 0.7, within, covered, honoured, F, fails | held: the same, layouts worse |");
    for (const [r] of RULES) {
      const line = (rows) => { const s = stats(rows, r); return `${f2(s.ratio)}, ${f2(s.under)}, ${f2(s.good)}, ${f2(s.covered)}, ${f2(s.honoured)}, ${f2(s.F)}`; };
      console.log(`| ${r} | ${line(F)}, ${r === "R0" ? "" : judge(F, r).join("") || "none"} | ${line(H)}, ${r === "R0" ? "" : `${judge(H, r).join("") || "none"}; ${layoutFails(H, r).join(" ") || "no layout"}`} |`);
    }
    const passing = RULES.map(([r]) => r).filter((r) => r !== "R0" && !judge(F, r).length).sort((a, b) => lnErr(F, a) - lnErr(F, b));
    if (!passing.length) { console.log("no rule passes on the fit layouts"); continue; }
    const c = passing[0], failed = judge(H, c), worse = layoutFails(H, c);
    console.log(`chosen on fit: ${c}; held out ${!failed.length && !worse.length ? "PASSES" : `FAILS (${[...failed, ...(worse.length ? ["f"] : [])].join("")})`}`);
  }
  console.log("\nby shape and route, today: ratio / F");
  for (const [k, v] of Map.groupBy(all, (x) => `${x.shape} ${x.route}`)) console.log(k, f2(median(v.map((x) => x.rules.R0.ratio))), f2(median(v.map((x) => x.rules.R0.F))), `(${v.length})`);
}

// run as a script only: a check of the app's own runs imports the steps above
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), counting = args.includes("--count"), all = [];
  if (args.includes("--report")) {
    const rows = args.slice(args.indexOf("--report") + 1).flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")));
    const made = rows.filter((x) => PATTERNS[x.layout] && x.shape !== "review"), fit = rows.filter((x) => FIT.includes(x.layout)), held = rows.filter((x) => HELD.includes(x.layout));
    const review = rows.filter((x) => x.shape === "review"); if (review.length) reviewReport(review);
    if (made.length) betweenReport(made, "Made-up patterns", true);
    if (fit.length) betweenReport(fit, "The samples' layouts, fit half", false);
    if (held.length) betweenReport(held, "The samples' layouts, held-out half", false);
    process.exit(0);
  }
  if (args.includes("--told-report")) { toldReport(args.slice(args.indexOf("--told-report") + 1).flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")))); process.exit(0); }
  if (args.includes("--told")) {
    const set = args[args.indexOf("--told") + 1], t0 = Date.now(), sets = set === "review" ? [reviewBodies] : set === "real" ? [...FIT, ...HELD].map((n, i) => () => bodiesOf(n, 5590 + i)) : Object.keys(PATTERNS).map((n, i) => () => patternBodies(n, 5721 + i));
    for (const f of sets) for (const b of f()) all.push(...told(b));
    fs.writeFileSync(args[args.indexOf("--json") + 1], JSON.stringify(all)); console.log(`${all.length} results, ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(0);
  }
  if (args.includes("--between")) {
    const set = args[args.indexOf("--between") + 1], real = set === "real", [part, of] = (args[args.indexOf("--part") + 1 || args.length] || "1/1").split("/").map(Number), t0 = Date.now();
    const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null; // one pattern, by name
    const names = real ? [...FIT, ...HELD] : Object.keys(PATTERNS), bodies = (set === "review" ? [reviewBodies().filter((b) => !only || b.layout === only)] : names).flatMap((n, i) => (Array.isArray(n) ? n : only && n !== only ? [] : real ? bodiesOf(n, 5590 + i) : patternBodies(n, 5721 + i))).filter((_, i) => i % of === part - 1);
    for (const b of bodies) all.push(...between(b));
    fs.writeFileSync(args[args.indexOf("--json") + 1], JSON.stringify(all));
    console.log(`${all.length} results, ${Math.round((Date.now() - t0) / 1000)} s`);
    process.exit(0);
  }
  if (args.includes("--smoke")) { // one body of a fit and of a held-out layout, every step run, nothing printed but the time: a crash shows before the marks are judged
    const t0 = Date.now(), results = ["gsq_black_mountain", "wa_gold"].flatMap((n) => study(bodiesOf(n, 1)[0])), log = console.log;
    console.log = () => {};
    report(results);
    console.log = log;
    console.log(`smoke ok, ${results.length} results, ${((Date.now() - t0) / 1000).toFixed(0)} s with the two layouts' setup`);
    process.exit(0);
  }
  for (const [i, name] of [...FIT, ...HELD].entries()) {
    const bodies = bodiesOf(name, 5590 + i);
    console.error(`${name}: ${SHAPES.map((s) => `${s} ${bodies.filter((b) => b.shape === s).length}`).join(", ")}; hole spacing ${Math.round(bodies[0]?.S ?? load(name).auto.spacing)} m`);
    if (!counting) for (const b of bodies) all.push(...study(b));
  }
  if (!counting) {
    report(all);
    const out = args.indexOf("--json");
    if (out >= 0) fs.writeFileSync(args[out + 1], JSON.stringify(all));
  }
}
