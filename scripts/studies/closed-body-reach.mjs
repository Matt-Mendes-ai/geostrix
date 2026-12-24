// TASKS.csv #5590 — how far a closed body should reach: made-up bodies on the real hole layouts of the bundled samples, built with
// the app's own steps. The method and the pass marks are in docs/ideas/closed-body-reach.md, written before the first run.
//   node scripts/studies/closed-body-reach.mjs [--count | --smoke] [--json file]      (--count: only how many bodies each layout holds)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Papa from "papaparse";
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

export const clip = (g, inside, dist) => { const near = hashed(inside, dist), values = Float64Array.from(g.values); eachNode(g, (x, y, z, n) => { if (values[n] >= 0.5 && !near(x, y, z)) values[n] = 0; }); return { ...g, values }; };
function eachNode(g, fn) { for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) fn(g.origin.x + i * g.cell, g.origin.y + j * g.cell, g.origin.z + k * g.cell, i + g.nx * (j + g.ny * k)); }
const valueAt = (g, p) => { const i = Math.round((p.x - g.origin.x) / g.cell), j = Math.round((p.y - g.origin.y) / g.cell), k = Math.round((p.z - g.origin.z) / g.cell); return i < 0 || j < 0 || k < 0 || i >= g.nx || j >= g.ny || k >= g.nz ? 0 : g.values[i + g.nx * (j + g.ny * k)]; };

export function volumeOf(g) {
  const mc = marchingCubes(g.values, g.nx, g.ny, g.nz, 0.5, { origin: g.origin, spacing: g.cellSize, noData: "outside" });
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
