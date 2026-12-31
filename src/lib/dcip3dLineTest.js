// TASKS.csv #6112 (Matt's yes to the drawing, 2026-12-30) — the line test of a 3D IP result: each line's chargeability is left out in turn, the rest is inverted again on the same resistivity, and
// what comes back for the line is set beside what was measured there and beside one flat value, the median of the other lines. The engine does the runs (dcip3d.py line_test); here: the
// request built again from the project's lines, whether it is still the run's own, and what is kept with the chargeability model's readings (readings3d.lineTest).
import { b64ToBytes, b64ToF32, f32ToB64 } from "./base64.js";
import { build3dRequest, lineIn3d, thin } from "./dcip3d.js";
import { readingsOf, rolesOf } from "./dcip3dReadings.js";
import { median } from "./arrayStats.js";

export const PREDICTED = 0.75; // a line counts as predicted when its error is at most this share of the flat value's: a model that is itself nearly flat does not pass

// the lines with chargeability readings, in the run's order -> [{ k: into names, name, at: its readings }]
export function linesIn(d) {
  if (!d?.lines) return [];
  const at = d.names.map(() => []);
  d.lines.forEach((k, i) => at[k]?.push(i));
  return d.names.map((name, k) => ({ k, name, at: at[k] })).filter((l) => l.at.length);
}
// a run of several lines with a chargeability. Its readings may be missing (a model made before they were kept): then it can't be tested, and the view says so
export const hasLineTest = (run) => run?.tool === "lines" && !!run.ip && (!readingsOf(run.ip) || linesIn(readingsOf(run.ip)).length > 1);

const near = (a, b, tol) => a.length === b.length && a.every((v, i) => (v == null ? b[i] == null : Math.abs(v - b[i]) <= tol));
const electrodesOf = (d, i) => [0, 1, 2, 3].flatMap((k) => { const e = d.ends[4 * i + k]; return e < 0 ? [null, null, null] : d.electrodes[e]; });
// the readings a model keeps are these of the request: the same places and the same values
function same(d, request, observed, use) {
  const at = request.readings.map((_, i) => i).filter((i) => !use || use[i]);
  return d.n === at.length && at.every((i, j) => near(request.readings[i], electrodesOf(d, j), 0.05) && Math.abs(observed[i] - d.observed[j]) <= 1e-5 * Math.max(1, Math.abs(observed[i])));
}

// hide: the lines to leave out, as places in the readings' names. -> { request, names } or null: the project's lines are not as they were in the run
export function lineTestRequest(run, dcipLines, terrain, hide) {
  const ip = readingsOf(run.ip), dc = readingsOf(run.dc), p = run.params, u = p.uncertainty || {};
  const lines = (ip?.names || []).map((name) => dcipLines.map((e) => (e.name === name ? lineIn3d(e, terrain) : null)).find((l) => l?.ok));
  if (!lines.length || lines.some((l) => !l)) return null;
  const step = Number(/^every (\d+)/.exec(p.currentPositions || "")?.[1]) || 1;
  const request = build3dRequest(lines, terrain, { core: p.mesh?.coreM, depth: p.mesh?.coreDepthM, step, pct: u.resistivityPercent, floor: u.resistivityFloor, ipPct: u.chargeabilityPercent, ipFloor: u.chargeabilityFloorMvV,
    maxIter: p.fit?.maxIterations, geometricFactor: p.geometricFactor || "flat" });
  if (!request.chargeability || !same(ip, request, request.chargeability, request.ipUse) || (dc && !same(dc, request, request.rho))) return null;
  // #6113 — a run made before the chargeability started at the median of its readings started at 1: its lines are tested from there too
  return { ...request, ...(p.fit?.ip?.startFrom ? {} : { ipStart: 1 }), lineTest: { lineOf: lines.flatMap((l, k) => thin(l, step).rho.map(() => k)), hide, cut: Number(p.supportCutoff) || 0 } };
}

const off = (predicted, d) => Math.sqrt(d.observed.reduce((s, _, i) => s + ((predicted[i] - d.predicted[i]) / d.error[i]) ** 2, 0) / d.n);
// the engine's reply -> what the chargeability model keeps, with the lines tested before; null: the engine did not find the run's own model again (the ground under the lines, or the engine, has changed)
export function lineTestRecord(result, request, run) {
  const ip = readingsOf(run.ip), dc = readingsOf(run.dc), used = request.readings.map((_, i) => i).filter((i) => !request.ipUse || request.ipUse[i]), pick = (v) => used.map((i) => v[i]);
  if (off(pick(result.predicted), ip) > 0.2 || (dc && off(result.dcPredicted, dc) > 0.2)) return null;
  const had = run.ip.readings3d.lineTest, predicted = lineTestOf(run.ip) ? b64ToF32(had.predicted) : new Float32Array(ip.n).fill(NaN), lines = lineTestOf(run.ip) ? had.lines.filter((l) => !result.lines.some((q) => q.line === l.k)) : [];
  for (const q of result.lines) {
    pick(q.predicted).forEach((v, i) => { if (v != null) predicted[i] = v; });
    lines.push({ k: q.line, fit: q.phi_d / q.target, top: q.top });
  }
  return { predicted: f32ToB64(predicted), top: result.top, resistivityReadings: request.rho.length, lines: lines.sort((a, b) => a.k - b.k) };
}

const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length, place = (t) => Array.isArray(t) && t.length === 4 && t.every(Number.isFinite);
const known = new WeakMap();
// -> { lines: [{ k, name, at, predicted (one per reading of it), err, flat, flatErr, state: "yes" | "level" | "no", fit, top, moved: m, or null with no body to follow }], top, resistivityReadings, passed } | null: not run
export function lineTestOf(model) {
  const t = model?.readings3d?.lineTest, d = t && readingsOf(model);
  if (!d || !d.lines || !Array.isArray(t.lines) || !t.lines.length || !place(t.top) || typeof t.predicted !== "string") return null;
  if (known.has(t)) return known.get(t);
  let out = null;
  if (b64ToBytes(t.predicted).length === 4 * d.n) {
    const predicted = b64ToF32(t.predicted), all = linesIn(d), lines = [];
    for (const l of t.lines) {
      const line = all.find((q) => q.k === l.k), pred = line?.at.map((i) => predicted[i]);
      if (!line || !place(l.top) || !pred.every(Number.isFinite) || line.at.length === d.n) continue;
      const flat = median(Array.from(d.observed).filter((_, i) => d.lines[i] !== l.k)), err = mean(line.at.map((i, j) => Math.abs(pred[j] - d.observed[i]))), flatErr = mean(line.at.map((i) => Math.abs(flat - d.observed[i])));
      const body = t.top[3] > 0 && l.top[3] > 0;
      lines.push({ ...line, predicted: pred, err, flat, flatErr, state: err <= PREDICTED * flatErr ? "yes" : err < flatErr ? "level" : "no", fit: l.fit, top: l.top, moved: body ? Math.round(Math.hypot(...[0, 1, 2].map((k) => l.top[k] - t.top[k])) / 10) * 10 : null });
    }
    if (lines.length) out = { lines, top: t.top, resistivityReadings: t.resistivityReadings, passed: lines.filter((l) => l.state === "yes").length };
  }
  known.set(t, out);
  return out;
}

// where a reading and a line stand in the pictures: the electrodes near the survey, a remote one left out. -> { axis: 0 east | 1 north (the way the line runs), x: one per reading, ends }
export function alongLine(d, at) {
  const { far } = rolesOf(d), pts = at.map((i) => [0, 1, 2, 3].map((k) => d.ends[4 * i + k]).filter((e) => e >= 0 && !far.has(e)).map((e) => d.electrodes[e]));
  const all = pts.flat(), range = (k) => all.reduce((r, p) => [Math.min(r[0], p[k]), Math.max(r[1], p[k])], [Infinity, -Infinity]), span = (k) => { const [a, b] = range(k); return b - a; };
  const axis = span(1) > span(0) ? 1 : 0, order = [...new Set(all)].sort((a, b) => a[axis] - b[axis]);
  return { axis, x: pts.map((p) => mean(p.map((q) => q[axis]))), range: range(axis), ends: order };
}

// for a spreadsheet: every reading of the lines tested. English, as every export
export function lineTestCsv(d, test, unit) {
  const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v), fig = (v) => String(+v.toPrecision(6));
  const head = ["LINE_HIDDEN", "READING", `OBSERVED_${unit}`, `PREDICTED_FROM_OTHER_LINES_${unit}`, `MEDIAN_OF_OTHER_LINES_${unit}`];
  return [head.map(q).join(","), ...test.lines.flatMap((l) => l.at.map((i, j) => [l.name, String(d.rows[i]), fig(d.observed[i]), fig(l.predicted[j]), fig(l.flat)].map(q).join(",")))].join("\n");
}
