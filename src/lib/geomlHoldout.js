// TASKS.csv #5579 / #5580 (Codex Predictive review ML01, ML02) — the held-back score of a geoML rock unit. The run was sized (planDomain: which holes,
// the spacings, dense sampling) on every hole, the held-back ones included, and the test trained with those settings: shortening one held-back hole
// moved the training spacing. The test is now planned from the training holes alone; the final model still uses every hole. Pure: no React, no DOM.
import { planDomain, FOCUS_M, FOCUS_SPACING, FOCUS_OTHER } from "./geomlPlan.js";

// The add-on's own rule (models.py _held_out_split, #5059): every 4th hole by id, taken apart among the logged holes with and without the unit
export function heldOutSplit({ collars, intervals, targets, exclude = new Set() }) {
  const collared = new Set(collars.map((c) => String(c.hole_id))), logged = new Map();
  for (const r of intervals) {
    const h = String(r.hole_id), v = String(r.value);
    if (collared.has(h) && !exclude.has(v)) logged.set(h, !!logged.get(h) || targets.has(v));
  }
  const pick = (cut) => [...logged].filter(([, c]) => c === cut).map(([h]) => h).sort();
  const withUnit = pick(true), without = pick(false), every4th = (a) => a.filter((_, i) => i % 4 === 3);
  return { withUnit, without, held: new Set([...every4th(withUnit), ...every4th(without)]) };
}

// q: planDomain's own arguments, over the whole project; held: a fixed split (tests), else the rule's. -> { held, train, test (ids), plan } or null
// when the rule holds nothing back. test: the held-back holes the training plan covers: when it takes only the holes near the unit, the others lie outside the model
export function heldOutPlan(q, held = heldOutSplit(q).held) {
  if (!held.size) return null;
  const exclude = q.exclude || new Set(), out = (r) => !held.has(String(r.hole_id));
  const collars = q.collars.filter(out), intervals = q.intervals.filter(out), plan = planDomain({ ...q, collars, intervals });
  let test = [...held];
  if (plan.focused) {
    const withUnit = new Set(intervals.filter((r) => q.targets.has(String(r.value)) && !exclude.has(String(r.value))).map((r) => String(r.hole_id)));
    const anchors = collars.filter((c) => withUnit.has(String(c.hole_id))), d = q.focusM ?? FOCUS_M;
    const byId = new Map(q.collars.map((c) => [String(c.hole_id), c]));
    test = test.filter((h) => { const c = byId.get(h); return c && anchors.some((a) => Math.hypot(a.x - c.x, a.y - c.y) <= d); });
  }
  return { held, train: plan.holeIds || new Set(collars.map((c) => String(c.hole_id))), test: new Set(test), plan };
}

// What the add-on is sent (0.1.10+: feature "held_out_plan"; an older one is not sent it and tests with the run's own settings, as before).
// params: the run's; holes(ids): { collars, survey } as the run sends them. extra: the test's holes the run itself leaves out
export function heldOutRequest(h, params, holes, intervals) {
  const sent = new Set(params.collars.map((c) => c.hole_id)), more = new Set([...h.train, ...h.test].filter((id) => !sent.has(id)));
  return {
    train: [...h.train], test: [...h.test], held: h.held.size, train_spacing: h.plan.trainSpacing, inducing_spacing: h.plan.inducingSpacing,
    ...(h.plan.denseOn ? { focus_spacing: FOCUS_SPACING, focus_other: FOCUS_OTHER } : {}),
    ...(more.size ? { extra: { ...holes(more), intervals: intervals.filter((r) => more.has(r.hole_id)) } } : {}),
  };
}

// #5580 — the usual distance from a tested hole to the nearest trained one: a hole 5 m from one the model saw scores well whatever the model is. Between
// the logged parts of the traces (fans share a collar and part at depth); the middle of each hole, then the middle of the holes. -> metres, or null
export function heldOutDistance({ test, train, intervals, collars, survey, desurveyHole, pointOnTrace, method }) {
  const range = new Map(), stations = new Map(), collarOf = new Map(collars.map((c) => [String(c.hole_id), c]));
  for (const r of intervals) { const k = String(r.hole_id), g = range.get(k); if (g) { g[0] = Math.min(g[0], r.from); g[1] = Math.max(g[1], r.to); } else range.set(k, [r.from, r.to]); }
  for (const s of survey || []) { const k = String(s.hole_id); (stations.get(k) || stations.set(k, []).get(k)).push(s); }
  const line = (id, step) => { // points down the logged part of the hole
    const g = range.get(id), c = collarOf.get(id), t = g && c ? desurveyHole(c, stations.get(id) || [], method) : null;
    if (!t?.length) return [];
    const from = Math.max(g[0], t[0].md), to = Math.min(g[1], t[t.length - 1].md), n = Math.max(1, Math.min(200, Math.ceil((to - from) / step)));
    return to < from ? [] : Array.from({ length: n + 1 }, (_, i) => pointOnTrace(t, from + ((to - from) * i) / n));
  };
  const middle = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const lines = [...train].map((id) => line(id, 20)).filter((l) => l.length);
  if (!lines.length) return null;
  const toLine = (p, l) => { // squared distance to the polyline
    let best = Infinity;
    for (let i = 0; i < l.length; i++) {
      const a = l[i], b = l[i + 1] || a, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = dx * dx + dy * dy + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / L)) : 0;
      const d = (a.x + t * dx - p.x) ** 2 + (a.y + t * dy - p.y) ** 2 + (a.z + t * dz - p.z) ** 2;
      if (d < best) best = d;
    }
    return best;
  };
  const d = middle([...test].map((id) => middle(line(id, 25).filter((_, i, a) => a.length <= 20 || i % Math.ceil(a.length / 20) === 0).map((p) => { let b = Infinity; for (const l of lines) b = Math.min(b, toLine(p, l)); return Math.sqrt(b); }))));
  return d == null ? null : d;
}
